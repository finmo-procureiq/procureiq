// Free, rule-based risk checks for a purchase request. No AI model or paid service involved.
export type Flag = { level: 'high' | 'medium' | 'info'; title: string; detail: string }

export async function riskFlags(svc: any, poId: string): Promise<{ flags: Flag[]; suggestedAccount: string | null }> {
  const { data: po } = await svc.from('purchase_orders')
    .select('id, company_id, supplier_id, amount, currency, invoice_ref, created_by, created_at, po_number')
    .eq('id', poId).maybeSingle()
  if (!po) return { flags: [], suggestedAccount: null }
  const flags: Flag[] = []

  // 1. Same invoice number from the same supplier already on another request
  if (po.invoice_ref && po.supplier_id) {
    const { data: dups } = await svc.from('purchase_orders').select('po_number, status, amount')
      .eq('supplier_id', po.supplier_id).ilike('invoice_ref', po.invoice_ref).neq('id', po.id)
      .not('status', 'in', '(cancelled,rejected)').limit(3)
    if (dups?.length) flags.push({ level: 'high', title: 'Possible duplicate invoice',
      detail: `Invoice ${po.invoice_ref} from this supplier is already on ${dups.map((d: any) => d.po_number).join(', ')}.` })
  }

  // 2. Amount compared with this supplier's history
  if (po.supplier_id) {
    const { data: hist } = await svc.from('purchase_orders').select('amount, created_at')
      .eq('supplier_id', po.supplier_id).eq('currency', po.currency).neq('id', po.id)
      .in('status', ['approved', 'closed', 'pending_l1', 'pending_l2', 'pending_l3']).limit(50)
    const amts = (hist || []).map((h: any) => Number(h.amount)).filter((n: number) => n > 0)
    if (amts.length === 0) {
      flags.push({ level: 'medium', title: 'First request for this supplier', detail: 'No earlier approved spend with this supplier in this currency.' })
    } else {
      const avg = amts.reduce((a: number, b: number) => a + b, 0) / amts.length
      const max = Math.max(...amts)
      const a = Number(po.amount)
      if (amts.length >= 2 && a > avg * 2.5 && a > max) flags.push({ level: 'high', title: 'Amount well above usual',
        detail: `${a.toLocaleString()} vs a typical ${Math.round(avg).toLocaleString()} (highest before: ${Math.round(max).toLocaleString()}).` })
      else if (amts.length >= 2 && a > avg * 1.8) flags.push({ level: 'medium', title: 'Amount above usual',
        detail: `${a.toLocaleString()} vs a typical ${Math.round(avg).toLocaleString()} for this supplier.` })
    }
  }

  // 3. Missing bill, round figure, missing invoice number
  const { data: files } = await svc.storage.from('attachments').list(`purchase_orders/${po.id}`, { limit: 5 })
  if (!files || files.filter((f: any) => f.name && !f.name.startsWith('.')).length === 0)
    flags.push({ level: 'medium', title: 'No bill attached', detail: 'Nothing is attached to this request yet.' })
  if (!po.invoice_ref) flags.push({ level: 'info', title: 'No invoice number', detail: 'The request has no invoice reference.' })
  const amt = Number(po.amount)
  if (amt >= 10000 && amt % 1000 === 0) flags.push({ level: 'info', title: 'Round amount', detail: 'Exact round figures are worth a second look against the bill.' })

  // 4. Ledger suggestion: the account most often used for this supplier's earlier Xero pushes
  let suggestedAccount: string | null = null
  if (po.supplier_id) {
    const { data: prior } = await svc.from('purchase_orders').select('id').eq('supplier_id', po.supplier_id).eq('company_id', po.company_id).eq('erp_status', 'pushed').neq('id', po.id).limit(30)
    const ids = (prior || []).map((p: any) => p.id)
    if (ids.length) {
      const { data: logs } = await svc.from('audit_log').select('new_values').eq('action', 'ERP_PUSH').in('entity_id', ids).limit(60)
      const tally: Record<string, number> = {}
      for (const l of logs || []) { const c = l.new_values?.account_code; if (c) tally[c] = (tally[c] || 0) + 1 }
      suggestedAccount = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || null
    }
  }
  const order = { high: 0, medium: 1, info: 2 } as const
  return { flags: flags.sort((a, b) => order[a.level] - order[b.level]), suggestedAccount }
}
