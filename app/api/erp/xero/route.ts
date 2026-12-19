import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { pushBill, xeroAppConfigured, loadPoAttachments } from '@/lib/xero'

export const dynamic = 'force-dynamic'

async function who() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user ? { supabase, user } : null
}

// GET: Xero connection status per entity the user belongs to (Finance/Admin see push availability, Admin sees connect state)
export async function GET() {
  const a = await who()
  if (!a) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('company_id, roles').eq('user_id', a.user.id).eq('is_active', true)
  const ids = (mem || []).filter((m: any) => (m.roles || []).some((r: string) => ['FINANCE', 'ADMIN'].includes(r))).map((m: any) => m.company_id)
  const { data: conns } = ids.length ? await svc.from('erp_connections').select('company_id, tenant_name, updated_at').eq('provider', 'xero').in('company_id', ids) : { data: [] as any[] }
  const configured: Record<string, boolean> = {}; const tenants: Record<string, string> = {}
  ;(conns || []).forEach((c: any) => { configured[c.company_id] = true; tenants[c.company_id] = c.tenant_name || 'Xero organisation' })
  return NextResponse.json({ appConfigured: xeroAppConfigured(), configured, tenants })
}

// DELETE ?company_id=: Admin disconnects an entity from Xero (removes the stored tokens)
export async function DELETE(req: NextRequest) {
  const a = await who()
  if (!a) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const cid = new URL(req.url).searchParams.get('company_id')
  if (!cid) return NextResponse.json({ error: 'company_id required' }, { status: 400 })
  const svc = createServiceClient()
  const { data: m } = await svc.from('company_members').select('roles').eq('user_id', a.user.id).eq('company_id', cid).eq('is_active', true).maybeSingle()
  if (!(m?.roles || []).includes('ADMIN')) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  await svc.from('erp_connections').delete().eq('company_id', cid).eq('provider', 'xero')
  await svc.from('audit_log').insert({ company_id: cid, user_id: a.user.id, user_name: a.user.email, user_email: a.user.email, action: 'ERP_DISCONNECT', entity_type: 'company', entity_id: cid, entity_ref: 'xero', new_values: { provider: 'xero' }, severity: 'warning' })
  return NextResponse.json({ ok: true })
}

// POST { poId, accountCode, mode }: push one approved request to Xero (mode DRAFT or AUTHORISED), coded to the chosen ledger, with its ProcureIQ documents attached
export async function POST(req: NextRequest) {
  const a = await who()
  if (!a) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const { poId, accountCode, mode } = await req.json().catch(() => ({}))
  if (!poId) return NextResponse.json({ error: 'poId required' }, { status: 400 })
  if (!accountCode || typeof accountCode !== 'string') return NextResponse.json({ error: 'Choose a ledger account first' }, { status: 400 })
  const status = mode === 'DRAFT' ? 'DRAFT' : 'AUTHORISED'

  const svc = createServiceClient()
  const { data: po } = await svc.from('purchase_orders')
    .select('id, po_number, title, description, department, amount, tax_amount, currency, status, company_id, required_by, final_action_at, invoice_ref, erp_status, erp_bill_id, supplier:suppliers(name, contact_email, gstin)')
    .eq('id', poId).maybeSingle()
  if (!po) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', a.user.id).eq('company_id', po.company_id).eq('is_active', true).maybeSingle()
  if (!(mem?.roles || []).some((r: string) => ['FINANCE', 'ADMIN'].includes(r))) return NextResponse.json({ error: 'Only Finance or Admin can push to Xero' }, { status: 403 })
  if (po.status !== 'approved') return NextResponse.json({ error: 'Only approved requests can be pushed' }, { status: 400 })
  if (po.erp_status === 'pushed') return NextResponse.json({ error: 'Already pushed to Xero', billId: po.erp_bill_id }, { status: 409 })

  const { data: co } = await svc.from('companies').select('code').eq('id', po.company_id).maybeSingle()
  if (!co) return NextResponse.json({ error: 'Entity not found' }, { status: 404 })
  if (!xeroAppConfigured()) return NextResponse.json({ error: 'Xero app credentials are not set on the server yet' }, { status: 400 })

  const sup: any = Array.isArray(po.supplier) ? po.supplier[0] : po.supplier
  const date = (po.final_action_at || new Date().toISOString()).slice(0, 10)
  const due = po.required_by || new Date(new Date(date).getTime() + 30 * 86400000).toISOString().slice(0, 10)
  try {
    const files = await loadPoAttachments(svc, po.id, true)
    if (!files.length) return NextResponse.json({ error: 'No invoice or bill is attached to this request in ProcureIQ. Attach the supplier invoice first, then push.' }, { status: 400 })
    const r = await pushBill(svc, po.company_id, co.code, {
      poId: po.id, poNumber: po.po_number, title: po.title, department: po.department,
      supplierName: sup?.name || 'Unknown supplier', supplierEmail: sup?.contact_email, supplierTaxNo: sup?.gstin,
      amount: Number(po.amount), taxAmount: Number(po.tax_amount || 0), currency: po.currency, date, dueDate: due, invoiceRef: po.invoice_ref || undefined,
      accountCode, status, attachments: files.map(f => ({ name: f.name, mime: f.mime, bytes: f.bytes as Buffer })),
    })
    await svc.from('purchase_orders').update({ erp_provider: 'xero', erp_bill_id: r.billId, erp_status: 'pushed', erp_pushed_at: new Date().toISOString(), erp_error: r.attachErrors.length ? ('Bill created; some attachments failed: ' + r.attachErrors.join(' | ')).slice(0, 400) : null }).eq('id', po.id)
    await svc.from('audit_log').insert({ company_id: po.company_id, user_id: a.user.id, user_name: a.user.email, user_email: a.user.email, action: 'ERP_PUSH', entity_type: 'purchase_order', entity_id: po.id, entity_ref: po.po_number, new_values: { provider: 'xero', bill_id: r.billId, bill_number: r.number, status, account_code: accountCode, attachments: r.attached }, severity: 'info' })
    return NextResponse.json({ ok: true, billId: r.billId, number: r.number, status, attached: r.attached, attachErrors: r.attachErrors })
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 400)
    await svc.from('purchase_orders').update({ erp_provider: 'xero', erp_status: 'failed', erp_error: msg }).eq('id', po.id)
    return NextResponse.json({ error: msg }, { status: 502 })
  }
}
