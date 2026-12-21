import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'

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
  const { data: c } = await svc.from('clients').select('id, name, status, plan_id, custom_price, billing_cycle').eq('id', link.client_id).maybeSingle()
  const { data: plan } = c?.plan_id ? await svc.from('plans').select('name, price_monthly, currency, max_entities, max_users').eq('id', c.plan_id).maybeSingle() : { data: null as any }
  const { data: invoices } = await svc.from('client_invoices').select('invoice_no, period_label, amount, currency, issued_on, due_on, status, paid_on, payment_ref').eq('client_id', link.client_id).neq('status', 'void').order('issued_on', { ascending: false })
  const { data: bank } = await svc.from('platform_settings').select('value').eq('key', 'bank_details').maybeSingle()
  return NextResponse.json({ client: { name: c?.name, status: c?.status }, plan, price: c?.custom_price ?? plan?.price_monthly ?? null, invoices: invoices || [], bank_details: bank?.value || '' })
}
