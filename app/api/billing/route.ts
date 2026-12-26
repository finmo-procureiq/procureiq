import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'
import { addDays, notifyAdmins, priceFor } from '@/lib/billing'

export const dynamic = 'force-dynamic'

// GET ?companyId=: the signed-in ADMIN's own client account: plan, invoices, and the bank details to pay into.
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const companyId = new URL(req.url).searchParams.get('companyId') || ''
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', companyId).eq('is_active', true).maybeSingle()
  if (!normaliseRoles(mem?.roles || []).includes('ADMIN')) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
  if (!link) return NextResponse.json({ client: null })
  const { data: c } = await svc.from('clients').select('id, name, status, plan_id, custom_price, billing_cycle, extra_users, extra_entities, currency').eq('id', link.client_id).maybeSingle()
  const { data: plan0 } = c?.plan_id ? await svc.from('plans').select('id, name, max_entities, max_users').eq('id', c.plan_id).maybeSingle() : { data: null as any }
  const { data: pr } = c?.plan_id ? await svc.from('plan_prices').select('*').eq('plan_id', c.plan_id) : { data: [] as any[] }
  const plan = priceFor(plan0, pr || [], c?.currency || 'INR')
  const { data: invoices } = await svc.from('client_invoices').select('invoice_no, period_label, amount, currency, issued_on, due_on, status, paid_on, payment_ref, kind, addon_type, addon_qty').eq('client_id', link.client_id).neq('status', 'void').order('issued_on', { ascending: false })
  const bankKeys = (c?.currency || 'INR') === 'USD' ? ['bank_details_usd'] : ['bank_details_inr', 'bank_details']
  const { data: bankRows } = await svc.from('platform_settings').select('key, value').in('key', bankKeys)
  const bank = { value: bankKeys.map(k => (bankRows || []).find((r: any) => r.key === k)?.value).find(Boolean) || '' }
  const ids = (await svc.from('client_companies').select('company_id').eq('client_id', link.client_id)).data?.map((x: any) => x.company_id) || []
  const { data: act } = ids.length ? await svc.from('company_members').select('user_id').in('company_id', ids).eq('is_active', true) : { data: [] as any[] }
  const usage = { users: new Set((act || []).map((a: any) => a.user_id)).size, entities: ids.length, extra_users: c?.extra_users || 0, extra_entities: c?.extra_entities || 0 }
  return NextResponse.json({ usage, client: { name: c?.name, status: c?.status }, plan, price: c?.custom_price ?? plan?.price_monthly ?? null, invoices: invoices || [], bank_details: bank?.value || '' })
}

// POST { companyId, type: 'user'|'entity', qty }: the Admin asks for extra capacity. An add-on invoice is raised; the extra seat
// becomes available only after that invoice is marked paid.
export async function POST(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', b.companyId || '').eq('is_active', true).maybeSingle()
  if (!normaliseRoles(mem?.roles || []).includes('ADMIN')) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const type = b.type === 'entity' ? 'entity' : 'user'
  const qty = Math.min(50, Math.max(1, Math.floor(Number(b.qty) || 1)))
  const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', b.companyId).maybeSingle()
  if (!link) return NextResponse.json({ error: 'No billing account linked' }, { status: 400 })
  const { data: c } = await svc.from('clients').select('id, plan_id, currency').eq('id', link.client_id).maybeSingle()
  const { data: plan0 } = c?.plan_id ? await svc.from('plans').select('id, name').eq('id', c.plan_id).maybeSingle() : { data: null as any }
  const { data: pr } = c?.plan_id ? await svc.from('plan_prices').select('*').eq('plan_id', c.plan_id) : { data: [] as any[] }
  const plan = priceFor(plan0, pr || [], c?.currency || 'INR')
  const unit = Number(type === 'entity' ? plan?.extra_entity_price : plan?.extra_user_price) || 0
  if (!unit) return NextResponse.json({ error: 'Extra capacity is not priced for your plan. Please contact the ProcureIQ team.' }, { status: 400 })
  const { data: open } = await svc.from('client_invoices').select('invoice_no, amount').eq('client_id', link.client_id).eq('kind', 'addon').eq('addon_type', type).eq('status', 'issued').maybeSingle()
  if (open) return NextResponse.json({ ok: true, existing: true, invoice_no: open.invoice_no, amount: open.amount })
  const today = new Date().toISOString().slice(0, 10)
  const no = `PIQ-ADD-${today.replace(/-/g, '')}-${Math.floor(Math.random() * 900 + 100)}`
  const amount = unit * qty
  const { error } = await svc.from('client_invoices').insert({ client_id: link.client_id, invoice_no: no, period_label: `${qty} extra ${type}${qty > 1 ? 's' : ''} (monthly)`, amount, currency: plan?.currency || 'INR', issued_on: today, due_on: addDays(today, 3), kind: 'addon', addon_type: type, addon_qty: qty })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await notifyAdmins(svc, link.client_id, `Add-on invoice ${no}`, `${qty} extra ${type}${qty > 1 ? 's' : ''}: ${plan?.currency || 'INR'} ${amount.toLocaleString('en-IN')}. The extra ${type} is available once the payment is received.`)
  return NextResponse.json({ ok: true, invoice_no: no, amount })
}
