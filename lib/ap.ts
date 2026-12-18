// Open accounts-payable (AP) items + aging buckets, shared by AP Aging screens.
// "Open" mirrors the Payments screen: recorded invoices not paid/cancelled, plus
// approved POs that have no recorded payment yet (due = required_by, else approval + 30 days).

export const BUCKETS = ['Current', '1–30', '31–60', '61–90', '90+'] as const

export type ApItem = {
  id: string
  company_id: string
  supplier: string
  invoice: string
  currency: string
  amount: number
  due_date: string
  status: string
  source: 'invoice' | 'po'
  days: number     // days past due as of the report date (<=0 means not yet due)
  bucket: number   // index into BUCKETS
}

export function bucketOf(daysPastDue: number): number {
  if (daysPastDue <= 0) return 0
  if (daysPastDue <= 30) return 1
  if (daysPastDue <= 60) return 2
  if (daysPastDue <= 90) return 3
  return 4
}

function daysBetween(dueISO: string, asOfISO: string): number {
  const d = Date.parse(dueISO.slice(0, 10) + 'T00:00:00Z')
  const a = Date.parse(asOfISO.slice(0, 10) + 'T00:00:00Z')
  return Math.floor((a - d) / 86400000)
}

const nameOf = (s: any) => (Array.isArray(s) ? s[0]?.name : s?.name) || '—'

export async function loadOpenAP(supabase: any, companyIds: string[], asOf: string): Promise<ApItem[]> {
  if (!companyIds.length) return []

  const { data: pays } = await supabase
    .from('payments')
    .select('id, company_id, invoice_number, invoice_amount, currency, due_date, status, po_id, supplier:suppliers(name)')
    .in('company_id', companyIds)
  const { data: pos } = await supabase
    .from('purchase_orders')
    .select('id, po_number, amount, currency, required_by, final_action_at, company_id, supplier:suppliers(name)')
    .in('company_id', companyIds)
    .eq('status', 'approved')

  const recordedPoIds = new Set((pays || []).map((p: any) => p.po_id).filter(Boolean))
  const items: ApItem[] = []

  for (const p of pays || []) {
    if (['paid', 'cancelled'].includes(p.status)) continue
    const days = daysBetween(p.due_date, asOf)
    items.push({
      id: p.id, company_id: p.company_id, supplier: nameOf(p.supplier), invoice: p.invoice_number,
      currency: p.currency || 'INR', amount: Number(p.invoice_amount || 0), due_date: p.due_date,
      status: p.status, source: 'invoice', days, bucket: bucketOf(days),
    })
  }
  for (const po of pos || []) {
    if (recordedPoIds.has(po.id)) continue
    const due = po.required_by || new Date(new Date(po.final_action_at || Date.now()).getTime() + 30 * 86400000).toISOString().slice(0, 10)
    const days = daysBetween(due, asOf)
    items.push({
      id: 'po-' + po.id, company_id: po.company_id, supplier: nameOf(po.supplier), invoice: po.po_number,
      currency: po.currency || 'INR', amount: Number(po.amount || 0), due_date: due,
      status: 'approved PO, no invoice recorded', source: 'po', days, bucket: bucketOf(days),
    })
  }
  return items
}
