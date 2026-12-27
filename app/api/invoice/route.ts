import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'
import { getSellers } from '@/lib/billing'

export const dynamic = 'force-dynamic'

// GET ?no=&companyId= : one invoice with the seller and buyer details, for the printable invoice page.
// Allowed for an Admin of the client that owns the invoice, or a platform owner (companyId not needed).
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const u = new URL(req.url); const no = u.searchParams.get('no') || '', companyId = u.searchParams.get('companyId') || ''
  const svc = createServiceClient()
  const { data: inv } = await svc.from('client_invoices').select('*').eq('invoice_no', no).neq('status', 'void').maybeSingle()
  if (!inv) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  const { data: own } = await svc.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle()
  if (!own) {
    const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', companyId).eq('is_active', true).maybeSingle()
    const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
    if (!normaliseRoles(mem?.roles || []).includes('ADMIN') || link?.client_id !== inv.client_id) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  }
  const { data: c } = await svc.from('clients').select('name, bill_name, bill_address, bill_gstin, bill_state_code, contact_email').eq('id', inv.client_id).maybeSingle()
  const s = await getSellers(svc)
  const seller = inv.seller_key === 'IN' ? s.IN : s.SG
  return NextResponse.json({ invoice: inv, seller: { ...seller, pan: inv.seller_key === 'IN' ? s.pan : '' }, buyer: { name: c?.bill_name || c?.name || '', address: c?.bill_address || '', gstin: c?.bill_gstin || '', state: c?.bill_state_code || '' } })
}
