// Monthly invoicing and add-on helpers. Billing is manual: invoices are recorded here, the client pays by bank transfer,
// and the platform owner marks them paid.
export const TERMS_DAYS = 7

const istDate = (d = new Date()) => new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Calcutta' }))
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d) }

// The plan as priced in the client's billing currency (plan_prices row). No row for that currency means no price (0).
export function priceFor(plan: any, prices: any[], currency: string) {
  if (!plan) return null
  const row = (prices || []).find((r: any) => r.plan_id === plan.id && r.currency === currency)
  return { ...plan, currency, price_monthly: Number(row?.price_monthly || 0), extra_user_price: Number(row?.extra_user_price || 0), extra_entity_price: Number(row?.extra_entity_price || 0) }
}

export function monthlyAmount(client: any, plan: any) {
  const base = client.custom_price != null ? Number(client.custom_price) : Number(plan?.price_monthly || 0)
  const extras = Number(client.extra_users || 0) * Number(plan?.extra_user_price || 0) + Number(client.extra_entities || 0) * Number(plan?.extra_entity_price || 0)
  return base + extras
}

// Creates this month's invoice (issued in advance) for every ACTIVE client that has a price. Safe to run twice: one per client per month.
export async function generateMonthlyInvoices(svc: any, opts: { dryRun?: boolean } = {}) {
  const now = istDate(); const today = ymd(now)
  const period = now.toLocaleString('en-US', { month: 'short', year: 'numeric' })
  const tag = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const { data: clients } = await svc.from('clients').select('*').eq('status', 'active').order('created_at')
  const { data: plans } = await svc.from('plans').select('*')
  const { data: prices } = await svc.from('plan_prices').select('*')
  const { data: all } = await svc.from('clients').select('id').order('created_at')
  const seq: Record<string, number> = {}; (all || []).forEach((c: any, i: number) => { seq[c.id] = i + 1 })
  const out: any[] = []
  for (const c of clients || []) {
    const plan = priceFor((plans || []).find((p: any) => p.id === c.plan_id), prices || [], c.currency || 'INR')
    let amount = monthlyAmount(c, plan); let label = period
    if (c.billing_cycle === 'yearly') {
      const start = new Date(c.started_on + 'T00:00:00')
      if (start.getMonth() !== now.getMonth()) { out.push({ client: c.name, skipped: 'yearly client, not their renewal month' }); continue }
      amount *= 12; label = `${period} (12 months)`
    }
    if (!amount) { out.push({ client: c.name, skipped: 'no price set' }); continue }
    const { data: dup } = await svc.from('client_invoices').select('id').eq('client_id', c.id).eq('kind', 'subscription').eq('period_label', label).neq('status', 'void').maybeSingle()
    if (dup) { out.push({ client: c.name, skipped: 'already invoiced for ' + label }); continue }
    const no = `PIQ-${tag}-${String(seq[c.id] || 0).padStart(3, '0')}`
    const currency = c.currency || 'INR'
    out.push({ client: c.name, invoice_no: no, period: label, amount, currency, due_on: addDays(today, TERMS_DAYS), created: !opts.dryRun })
    if (opts.dryRun) continue
    const { error } = await svc.from('client_invoices').insert({ client_id: c.id, invoice_no: no, period_label: label, amount, currency, issued_on: today, due_on: addDays(today, TERMS_DAYS), kind: 'subscription' })
    if (error) { out[out.length - 1].created = false; out[out.length - 1].error = error.message; continue }
    await notifyAdmins(svc, c.id, `New ProcureIQ invoice ${no}`, `Invoice for ${label}: ${currency} ${amount.toLocaleString('en-IN')}, due ${addDays(today, TERMS_DAYS)}. See Billing for payment details.`)
  }
  return { period, results: out }
}

// In-app notification (bell) and a best-effort email to the client's Admins.
export async function notifyAdmins(svc: any, clientId: string, title: string, body: string) {
  try {
    const { data: links } = await svc.from('client_companies').select('company_id').eq('client_id', clientId)
    const ids = (links || []).map((l: any) => l.company_id)
    if (!ids.length) return
    const { data: mem } = await svc.from('company_members').select('user_id, company_id, roles').in('company_id', ids).eq('is_active', true)
    const admins = new Map<string, string>()
    for (const m of mem || []) if ((m.roles || []).some((r: string) => ['ADMIN', 'SUPER_ADMIN'].includes(String(r).toUpperCase())) && !admins.has(m.user_id)) admins.set(m.user_id, m.company_id)
    for (const [uid, cid] of admins) await svc.from('notifications').insert({ company_id: cid, user_id: uid, title, body, type: 'info', action_url: '/billing', action_label: 'Open Billing' })
    if (admins.size && process.env.RESEND_API_KEY) {
      const { data: prof } = await svc.from('user_profiles').select('email').in('id', Array.from(admins.keys()))
      const to = (prof || []).map((p: any) => p.email).filter(Boolean)
      if (to.length) await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'onboarding@resend.dev', to, subject: title, html: `<p>${body}</p><p>Sign in to ProcureIQ and open Billing for the bank details.</p>` }) }).catch(() => {})
    }
  } catch {}
}

// Extra seats a client has paid for are applied when the owner marks an add-on invoice paid (and removed if that is undone).
export async function applyAddon(svc: any, inv: any, sign: 1 | -1) {
  if (inv.kind !== 'addon' || !inv.addon_type || !inv.addon_qty) return
  const col = inv.addon_type === 'entity' ? 'extra_entities' : 'extra_users'
  const { data: c } = await svc.from('clients').select(col).eq('id', inv.client_id).maybeSingle()
  const next = Math.max(0, Number((c as any)?.[col] || 0) + sign * Number(inv.addon_qty))
  await svc.from('clients').update({ [col]: next }).eq('id', inv.client_id)
}
