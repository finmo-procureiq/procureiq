import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'
import { addDays, notifyAdmins, priceFor, getSellers, taxFor } from '@/lib/billing'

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
  const { data: c } = await svc.from('clients').select('id, name, status, plan_id, custom_price, billing_cycle, extra_users, extra_entities, currency, trial_ends_on, suspended_reason, billing_exempt, bill_name, bill_address, bill_gstin, bill_state_code').eq('id', link.client_id).maybeSingle()
  const { data: plan0 } = c?.plan_id ? await svc.from('plans').select('id, name, max_entities, max_users').eq('id', c.plan_id).maybeSingle() : { data: null as any }
  const { data: pr } = c?.plan_id ? await svc.from('plan_prices').select('*').eq('plan_id', c.plan_id) : { data: [] as any[] }
  const plan = priceFor(plan0, pr || [], c?.currency || 'INR')
  const { data: invoices } = await svc.from('client_invoices').select('invoice_no, period_label, amount, currency, issued_on, due_on, status, paid_on, payment_ref, kind, addon_type, addon_qty, subtotal, tax_amount, tax_label').eq('client_id', link.client_id).neq('status', 'void').order('issued_on', { ascending: false })
  const bankKeys = (c?.currency || 'INR') === 'USD' ? ['bank_details_usd'] : ['bank_details_inr', 'bank_details']
  const { data: bankRows } = await svc.from('platform_settings').select('key, value').in('key', bankKeys)
  const bank = { value: bankKeys.map(k => (bankRows || []).find((r: any) => r.key === k)?.value).find(Boolean) || '' }
  const ids = (await svc.from('client_companies').select('company_id').eq('client_id', link.client_id)).data?.map((x: any) => x.company_id) || []
  const { data: act } = ids.length ? await svc.from('company_members').select('user_id').in('company_id', ids).eq('is_active', true) : { data: [] as any[] }
  const usage = { users: new Set((act || []).map((a: any) => a.user_id)).size, entities: ids.length, extra_users: c?.extra_users || 0, extra_entities: c?.extra_entities || 0 }
  const cur = c?.currency || 'INR'
  const { data: allPlans } = await svc.from('plans').select('id, name, max_entities, max_users').eq('is_active', true).order('price_monthly')
  const { data: allPr } = await svc.from('plan_prices').select('*').eq('currency', cur)
  const choices = (allPlans || []).map((p: any) => { const r = (allPr || []).find((x: any) => x.plan_id === p.id); return { id: p.id, name: p.name, max_entities: p.max_entities, max_users: p.max_users, price: Number(r?.price_monthly || 0), current: p.id === c?.plan_id } }).filter((p: any) => p.price > 0)
  const { data: sup } = await svc.from('platform_settings').select('value').eq('key', 'support_email').maybeSingle()
  return NextResponse.json({ choices, currency: cur, support_email: sup?.value || '', usage, client: { name: c?.name, status: c?.status, trial_ends_on: c?.trial_ends_on, suspended_reason: c?.suspended_reason, billing_exempt: !!c?.billing_exempt, bill_name: c?.bill_name || '', bill_address: c?.bill_address || '', bill_gstin: c?.bill_gstin || '', bill_state_code: c?.bill_state_code || '' }, plan, price: c?.custom_price ?? plan?.price_monthly ?? null, invoices: invoices || [], bank_details: bank?.value || '' })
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
  if (b.type === 'details') {
    const { data: l } = await svc.from('client_companies').select('client_id').eq('company_id', b.companyId).maybeSingle()
    if (!l) return NextResponse.json({ error: 'No billing account linked' }, { status: 400 })
    const t = (x: any, n: number) => String(x || '').trim().slice(0, n)
    const gstin = t(b.gstin, 15).toUpperCase()
    if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return NextResponse.json({ error: 'That GSTIN does not look right (15 characters, e.g. 29ABCDE1234F1Z5)' }, { status: 400 })
    const state = gstin ? gstin.slice(0, 2) : t(b.state_code, 2)
    await svc.from('clients').update({ bill_name: t(b.name, 120) || null, bill_address: t(b.address, 400) || null, bill_gstin: gstin || null, bill_state_code: state || null }).eq('id', l.client_id)
    return NextResponse.json({ ok: true })
  }
  if (b.type === 'plan') {
    const { data: link0 } = await svc.from('client_companies').select('client_id').eq('company_id', b.companyId).maybeSingle()
    if (!link0) return NextResponse.json({ error: 'No billing account linked' }, { status: 400 })
    const { data: np } = await svc.from('plans').select('id, name, max_users, max_entities, is_active').eq('id', b.planId || '').maybeSingle()
    if (!np || !np.is_active) return NextResponse.json({ error: 'Plan not available' }, { status: 400 })
    const { data: cl } = await svc.from('clients').select('extra_users, extra_entities, currency').eq('id', link0.client_id).maybeSingle()
    const { data: pr } = await svc.from('plan_prices').select('price_monthly').eq('plan_id', np.id).eq('currency', cl?.currency || 'INR').maybeSingle()
    if (!Number(pr?.price_monthly)) return NextResponse.json({ error: 'That plan has no price in your billing currency' }, { status: 400 })
    const ids = (await svc.from('client_companies').select('company_id').eq('client_id', link0.client_id)).data?.map((x: any) => x.company_id) || []
    const { data: act } = ids.length ? await svc.from('company_members').select('user_id').in('company_id', ids).eq('is_active', true) : { data: [] as any[] }
    const users = new Set((act || []).map((a: any) => a.user_id)).size
    if (np.max_users != null && users > np.max_users + (cl?.extra_users || 0)) return NextResponse.json({ error: `You have ${users} active users; ${np.name} allows ${np.max_users}. Deactivate users first or choose a bigger plan.` }, { status: 400 })
    if (np.max_entities != null && ids.length > np.max_entities + (cl?.extra_entities || 0)) return NextResponse.json({ error: `You have ${ids.length} entities; ${np.name} allows ${np.max_entities}.` }, { status: 400 })
    await svc.from('clients').update({ plan_id: np.id }).eq('id', link0.client_id)
    await svc.from('audit_log').insert({ company_id: b.companyId, user_id: user.id, user_email: user.email, user_name: user.email, action: 'PLAN_CHANGE', entity_type: 'organisation', entity_ref: link0.client_id, new_values: { plan: np.name }, severity: 'info' }).then(() => {}, () => {})
    return NextResponse.json({ ok: true, plan: np.name })
  }
  const type = b.type === 'entity' ? 'entity' : 'user'
  const qty = Math.min(50, Math.max(1, Math.floor(Number(b.qty) || 1)))
  const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', b.companyId).maybeSingle()
  if (!link) return NextResponse.json({ error: 'No billing account linked' }, { status: 400 })
  const { data: c } = await svc.from('clients').select('id, plan_id, currency, bill_state_code').eq('id', link.client_id).maybeSingle()
  const { data: plan0 } = c?.plan_id ? await svc.from('plans').select('id, name').eq('id', c.plan_id).maybeSingle() : { data: null as any }
  const { data: pr } = c?.plan_id ? await svc.from('plan_prices').select('*').eq('plan_id', c.plan_id) : { data: [] as any[] }
  const plan = priceFor(plan0, pr || [], c?.currency || 'INR')
  const unit = Number(type === 'entity' ? plan?.extra_entity_price : plan?.extra_user_price) || 0
  if (!unit) return NextResponse.json({ error: 'Extra capacity is not priced for your plan. Please contact the ProcureIQ team.' }, { status: 400 })
  const { data: open } = await svc.from('client_invoices').select('invoice_no, amount').eq('client_id', link.client_id).eq('kind', 'addon').eq('addon_type', type).eq('status', 'issued').maybeSingle()
  if (open) return NextResponse.json({ ok: true, existing: true, invoice_no: open.invoice_no, amount: open.amount })
  const today = new Date().toISOString().slice(0, 10)
  const no = `PIQ-ADD-${today.replace(/-/g, '')}-${Math.floor(Math.random() * 900 + 100)}`
  const sub = unit * qty
  const tx = taxFor(c, plan?.currency || 'INR', sub, await getSellers(svc))
  const amount = tx.amount
  const { error } = await svc.from('client_invoices').insert({ client_id: link.client_id, invoice_no: no, period_label: `${qty} extra ${type}${qty > 1 ? 's' : ''} (monthly)`, amount, currency: plan?.currency || 'INR', issued_on: today, due_on: addDays(today, 3), kind: 'addon', subtotal: tx.subtotal, tax_rate: tx.tax_rate, tax_amount: tx.tax_amount, tax_label: tx.tax_label, seller_key: tx.seller_key, tax_split: tx.tax_split, addon_type: type, addon_qty: qty })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await notifyAdmins(svc, link.client_id, `Add-on invoice ${no}`, `${qty} extra ${type}${qty > 1 ? 's' : ''}: ${plan?.currency || 'INR'} ${amount.toLocaleString('en-IN')}. The extra ${type} is available once the payment is received.`)
  return NextResponse.json({ ok: true, invoice_no: no, amount })
}
