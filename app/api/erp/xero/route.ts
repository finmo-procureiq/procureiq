import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { pushBill, xeroConfigured } from '@/lib/xero'

export const dynamic = 'force-dynamic'

async function who() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user ? { supabase, user } : null
}

// GET: which of the user's entities have Xero configured (so the UI only shows the button when it can work)
export async function GET() {
  const a = await who()
  if (!a) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('company_id, roles').eq('user_id', a.user.id).eq('is_active', true)
  const ids = (mem || []).filter((m: any) => (m.roles || []).some((r: string) => ['FINANCE', 'ADMIN'].includes(r))).map((m: any) => m.company_id)
  const { data: cos } = ids.length ? await svc.from('companies').select('id, code').in('id', ids) : { data: [] as any[] }
  const configured: Record<string, boolean> = {}
  ;(cos || []).forEach((c: any) => { configured[c.id] = xeroConfigured(c.code) })
  return NextResponse.json({ configured })
}

// POST { poId }: push one approved request to Xero as a draft bill
export async function POST(req: NextRequest) {
  const a = await who()
  if (!a) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const { poId } = await req.json().catch(() => ({}))
  if (!poId) return NextResponse.json({ error: 'poId required' }, { status: 400 })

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
  if (!co || !xeroConfigured(co.code)) return NextResponse.json({ error: `Xero is not connected for ${co?.code || 'this entity'} yet` }, { status: 400 })

  const sup: any = Array.isArray(po.supplier) ? po.supplier[0] : po.supplier
  const date = (po.final_action_at || new Date().toISOString()).slice(0, 10)
  const due = po.required_by || new Date(new Date(date).getTime() + 30 * 86400000).toISOString().slice(0, 10)
  try {
    const r = await pushBill(co.code, {
      poId: po.id, poNumber: po.po_number, title: po.title, description: po.description, department: po.department,
      supplierName: sup?.name || 'Unknown supplier', supplierEmail: sup?.contact_email, supplierTaxNo: sup?.gstin,
      amount: Number(po.amount), taxAmount: Number(po.tax_amount || 0), currency: po.currency, date, dueDate: due, invoiceRef: po.invoice_ref || undefined,
    })
    await svc.from('purchase_orders').update({ erp_provider: 'xero', erp_bill_id: r.billId, erp_status: 'pushed', erp_error: null, erp_pushed_at: new Date().toISOString() }).eq('id', po.id)
    await svc.from('audit_log').insert({ company_id: po.company_id, user_id: a.user.id, user_name: a.user.email, user_email: a.user.email, action: 'ERP_PUSH', entity_type: 'purchase_order', entity_id: po.id, entity_ref: po.po_number, new_values: { provider: 'xero', bill_id: r.billId, bill_number: r.number, status: 'DRAFT' }, severity: 'info' })
    return NextResponse.json({ ok: true, billId: r.billId, number: r.number })
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 400)
    await svc.from('purchase_orders').update({ erp_provider: 'xero', erp_status: 'failed', erp_error: msg }).eq('id', po.id)
    return NextResponse.json({ error: msg }, { status: 502 })
  }
}
