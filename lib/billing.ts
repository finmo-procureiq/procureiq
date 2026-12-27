// Monthly invoicing and add-on helpers. Billing is manual: invoices are recorded here, the client pays by bank transfer,
// and the platform owner marks them paid.
export const TERMS_DAYS = 7

const istDate = (d = new Date()) => new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Calcutta' }))
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d) }

// ---- Seller details and tax ----------------------------------------------------------------------------------------
// Indian-rupee clients are invoiced by the India company, everyone else by the Singapore company. All details are set by the owner
// (Clients & Billing > Legal details); nothing is hard-coded. GST is added on top of the plan price, only for INR invoices and only
// once the India company's GSTIN has been entered. USD invoices carry no tax (export of services).
export type Seller = { key: 'IN' | 'SG'; name: string; gstin: string; address: string; state: string; sac: string; uen: string }
export const SELLER_KEYS = ['legal_in_entity', 'legal_sg_entity', 'inv_in_gstin', 'inv_in_address', 'inv_in_state', 'inv_in_sac', 'inv_in_pan', 'inv_sg_uen', 'inv_sg_address', 'inv_gst_rate'] as const
export async function getSellers(svc: any): Promise<{ IN: Seller; SG: Seller; pan: string; rate: number }> {
  const { data } = await svc.from('platform_settings').select('key, value').in('key', SELLER_KEYS as unknown as string[])
  const g = (k: string) => String((data || []).find((r: any) => r.key === k)?.value || '').trim()
  const rate = Number(g('inv_gst_rate')); 
  return {
    IN: { key: 'IN', name: g('legal_in_entity'), gstin: g('inv_in_gstin'), address: g('inv_in_address'), state: g('inv_in_state'), sac: g('inv_in_sac'), uen: '' },
    SG: { key: 'SG', name: g('legal_sg_entity'), gstin: '', address: g('inv_sg_address'), state: '', sac: '', uen: g('inv_sg_uen') },
    pan: g('inv_in_pan'), rate: rate > 0 ? rate : 18,
  }
}
const r2 = (n: number) => Math.round(n * 100) / 100
export function taxFor(client: any, currency: string, subtotal: number, s: { IN: Seller; rate: number }) {
  if (currency === 'INR' && s.IN.gstin) {
    const tax = r2(subtotal * s.rate / 100)
    const same = !!client?.bill_state_code && client.bill_state_code === s.IN.state
    const split = same ? { cgst: r2(tax / 2), sgst: r2(tax - r2(tax / 2)), igst: 0 } : { cgst: 0, sgst: 0, igst: tax }
    return { subtotal, tax_rate: s.rate, tax_amount: tax, amount: r2(subtotal + tax), tax_label: same ? `CGST ${s.rate / 2}% + SGST ${s.rate / 2}%` : `IGST ${s.rate}%`, seller_key: 'IN', tax_split: split }
  }
  return { subtotal, tax_rate: 0, tax_amount: 0, amount: subtotal, tax_label: null as string | null, seller_key: currency === 'INR' ? 'IN' : 'SG', tax_split: null as any }
}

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

// Anniversary billing, in advance (as Xero does): a client is invoiced for the coming month on the same day each month,
// starting from its billing start date (for a trial, the day the trial ends). One invoice per cycle, no part-month charges.
const addMonthsClamped = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(y, m - 1 + n, 1); const dim = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
  t.setDate(Math.min(d, dim)); return ymd(t)
}
const fmtDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Creates the next due invoice for every ACTIVE, non-exempt client. Safe to run daily: at most one invoice per client per cycle.
export async function generateMonthlyInvoices(svc: any, opts: { dryRun?: boolean; clientIds?: string[] } = {}) {
  const today = ymd(istDate())
  let q = svc.from('clients').select('*').eq('status', 'active').eq('billing_exempt', false).order('created_at')
  if (opts.clientIds) q = q.in('id', opts.clientIds)
  const { data: clients } = await q
  const { data: plans } = await svc.from('plans').select('*')
  const { data: prices } = await svc.from('plan_prices').select('*')
  const { data: all } = await svc.from('clients').select('id').order('created_at')
  const seq: Record<string, number> = {}; (all || []).forEach((c: any, i: number) => { seq[c.id] = i + 1 })
  const out: any[] = []
  const sellers = await getSellers(svc)
  for (const c of clients || []) {
    const plan = priceFor((plans || []).find((p: any) => p.id === c.plan_id), prices || [], c.currency || 'INR')
    const yearly = c.billing_cycle === 'yearly'
    const stepM = yearly ? 12 : 1
    const { data: prior } = await svc.from('client_invoices').select('period_start').eq('client_id', c.id).eq('kind', 'subscription').neq('status', 'void').not('period_start', 'is', null).order('period_start')
    const anchor = prior?.[0]?.period_start || c.started_on || today
    const n = (prior || []).length
    const start = addMonthsClamped(anchor, n * stepM)
    const end = addDays(addMonthsClamped(anchor, (n + 1) * stepM), -1)
    if (start > today) { out.push({ client: c.name, skipped: `next invoice on ${fmtDate(start)}` }); continue }
    const subtotal = monthlyAmount(c, plan) * (yearly ? 12 : 1)
    if (!subtotal) { out.push({ client: c.name, skipped: 'no price set' }); continue }
    const tx = taxFor(c, c.currency || 'INR', subtotal, sellers)
    const amount = tx.amount
    const label = `${fmtDate(start)} to ${fmtDate(end)}`
    let no = `PIQ-${start.slice(0, 4)}${start.slice(5, 7)}-${String(seq[c.id] || 0).padStart(3, '0')}`
    const { data: clash } = await svc.from('client_invoices').select('id').eq('invoice_no', no).maybeSingle()
    if (clash) no += '-' + String(Date.now()).slice(-3)
    const currency = c.currency || 'INR'
    out.push({ client: c.name, invoice_no: no, period: label, amount, currency, due_on: addDays(today, TERMS_DAYS), created: !opts.dryRun })
    if (opts.dryRun) continue
    const { error } = await svc.from('client_invoices').insert({ client_id: c.id, invoice_no: no, period_label: label, period_start: start, period_end: end, amount, currency, issued_on: today, due_on: addDays(today, TERMS_DAYS), kind: 'subscription', subtotal: tx.subtotal, tax_rate: tx.tax_rate, tax_amount: tx.tax_amount, tax_label: tx.tax_label, seller_key: tx.seller_key, tax_split: tx.tax_split })
    if (error) { out[out.length - 1].created = false; out[out.length - 1].error = error.message; continue }
    await notifyAdmins(svc, c.id, `New ProcureIQ invoice ${no}`, `Invoice for ${label}: ${currency} ${amount.toLocaleString('en-IN')}, due ${addDays(today, TERMS_DAYS)}. See Billing for payment details.`)
  }
  return { period: fmtDate(today), results: out }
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


const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / 86400000)
export const REMINDER_DAYS_BEFORE_DUE = 2   // invoice is due on day 7, so reminders start on day 5

async function supportLine(svc: any) {
  const { data } = await svc.from('platform_settings').select('value').eq('key', 'support_email').maybeSingle()
  return data?.value ? ` To tell us about a payment you have already made, email ${data.value}.` : ''
}

// Reopens an account that was paused for an overdue invoice, once nothing overdue is left.
export async function maybeUnfreeze(svc: any, clientId: string) {
  const { data: c } = await svc.from('clients').select('status, suspended_reason').eq('id', clientId).maybeSingle()
  if (c?.status !== 'suspended' || c.suspended_reason !== 'overdue') return false
  const today = ymd(istDate())
  const { data: od } = await svc.from('client_invoices').select('id').eq('client_id', clientId).eq('kind', 'subscription').eq('status', 'issued').lt('due_on', today).limit(1)
  if (od?.length) return false
  await svc.from('clients').update({ status: 'active', suspended_reason: null }).eq('id', clientId)
  await notifyAdmins(svc, clientId, 'Your ProcureIQ account is open again', 'Thank you. Your payment is confirmed and everyone in your organisation can use ProcureIQ again.')
  return true
}

// Run once a day. Ends trials, sends reminders from day 5, pauses accounts whose invoice is past its due date.
// Clients marked billing_exempt are never invoiced, reminded or paused.
export async function runDailyBilling(svc: any) {
  const today = ymd(istDate())
  const log: any = { invoices_created: [], trial_converted: [], trial_ended_no_plan: [], trial_reminded: [], reminded: [], paused: [] }
  const support = await supportLine(svc)
  const { data: due } = await svc.from('clients').select('name').eq('status', 'closed').eq('purge_after', today).is('purged_at', null)
  for (const c of due || []) await notifyOwners(svc, 'A closed client is ready for data deletion', `${c.name} closed its account 30 days ago. Open Clients & Billing, select the client and use "Delete all data".`)
  const inv0 = await generateMonthlyInvoices(svc)
  log.invoices_created = inv0.results.filter((r: any) => r.created).map((r: any) => `${r.client} ${r.invoice_no}`)

  const { data: trials } = await svc.from('clients').select('*').eq('status', 'trial').eq('billing_exempt', false).not('trial_ends_on', 'is', null)
  for (const c of trials || []) {
    if (c.trial_ends_on < today) {
      if (c.plan_id) {
        await svc.from('clients').update({ status: 'active', started_on: today }).eq('id', c.id)
        await generateMonthlyInvoices(svc, { clientIds: [c.id] })
        await notifyAdmins(svc, c.id, 'Your free trial has ended', 'Your 7-day free trial is over and your first invoice has been raised. Open Billing to see it and how to pay. Your account is paused if it is not paid by the due date.')
        log.trial_converted.push(c.name)
      } else {
        await svc.from('clients').update({ status: 'suspended', suspended_reason: 'trial_ended' }).eq('id', c.id)
        log.trial_ended_no_plan.push(c.name)
      }
    } else if (daysBetween(today, c.trial_ends_on) === 2) {
      await notifyAdmins(svc, c.id, 'Your free trial ends in 2 days', `Your free trial ends on ${c.trial_ends_on}. Your first invoice is raised then. You can change plan any time from Billing.`)
      log.trial_reminded.push(c.name)
    }
  }

  const { data: open } = await svc.from('client_invoices').select('*').eq('kind', 'subscription').eq('status', 'issued')
  const { data: cls } = await svc.from('clients').select('id, name, status, billing_exempt')
  const cmap = new Map<string, any>((cls || []).map((c: any) => [c.id, c]))
  for (const inv of open || []) {
    const c = cmap.get(inv.client_id)
    if (!c || c.billing_exempt || c.status === 'closed') continue
    const amt = `${inv.currency} ${Number(inv.amount).toLocaleString('en-IN')}`
    if (inv.due_on < today) {
      if (c.status === 'active' || c.status === 'trial') {
        await svc.from('clients').update({ status: 'suspended', suspended_reason: 'overdue' }).eq('id', c.id)
        c.status = 'suspended'
        await notifyAdmins(svc, c.id, 'Your ProcureIQ account is paused', `Invoice ${inv.invoice_no} (${amt}) was due on ${inv.due_on} and is unpaid. Your account reopens automatically once the payment is confirmed. Open Billing for the bank details.${support}`)
        log.paused.push(c.name)
      }
    } else if (daysBetween(today, inv.due_on) <= REMINDER_DAYS_BEFORE_DUE && inv.last_reminded_on !== today && c.status !== 'suspended') {
      await notifyAdmins(svc, c.id, `Invoice ${inv.invoice_no} is due ${inv.due_on}`, `Invoice ${inv.invoice_no} (${amt}) is due on ${inv.due_on}. If it is not paid by then your ProcureIQ account will be paused until payment is received. Open Billing for the bank details.${support}`)
      await svc.from('client_invoices').update({ last_reminded_on: today }).eq('id', inv.id)
      log.reminded.push(`${c.name} ${inv.invoice_no}`)
    }
  }
  return { date: today, ...log }
}

// Tell the platform owner(s) something happened (bell + best-effort email). The recipient is whoever is in platform_owners.
export async function notifyOwners(svc: any, title: string, body: string) {
  try {
    const { data: owners } = await svc.from('platform_owners').select('user_id')
    const ids = (owners || []).map((o: any) => o.user_id)
    if (!ids.length) return
    for (const uid of ids) {
      const { data: m } = await svc.from('company_members').select('company_id').eq('user_id', uid).eq('is_active', true).limit(1)
      if (m?.[0]) await svc.from('notifications').insert({ company_id: m[0].company_id, user_id: uid, title, body, type: 'info', action_url: '/owner', action_label: 'Open Clients & Billing' })
    }
    if (process.env.RESEND_API_KEY) {
      const { data: prof } = await svc.from('user_profiles').select('email').in('id', ids)
      const to = (prof || []).map((p: any) => p.email).filter(Boolean)
      if (to.length) await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM || 'onboarding@resend.dev', to, subject: title, html: `<p>${body}</p>` }) }).catch(() => {})
    }
  } catch {}
}

// Permanently deletes a client's business data (all its entities and everything inside them) and the sign-ins that only belonged to it.
// Billing records (client row + invoices) are kept for tax purposes unless deleteRecord is set (used for test data only).
// Only ProcureIQ tables are touched.
export async function purgeClient(svc: any, clientId: string, opts: { deleteRecord?: boolean } = {}) {
  const { data: links } = await svc.from('client_companies').select('company_id').eq('client_id', clientId)
  const cids: string[] = (links || []).map((l: any) => l.company_id)
  const { data: mem } = cids.length ? await svc.from('company_members').select('user_id').in('company_id', cids) : { data: [] as any[] }
  const users = Array.from(new Set((mem || []).map((m: any) => m.user_id)))
  const counts: Record<string, number> = {}
  const del = async (table: string, col: string) => {
    if (!cids.length) return
    const { count, error } = await svc.from(table).delete({ count: 'exact' }).in(col, cids)
    if (!error) counts[table] = count || 0
  }
  for (const [t, c] of [['notifications', 'company_id'], ['email_queue', 'company_id'], ['approver_delegations', 'company_id'], ['user_sessions', 'company_id'], ['po_comments', 'company_id'],
    ['approval_steps', 'company_id'], ['payments', 'company_id'], ['purchase_orders', 'company_id'], ['suppliers', 'company_id'], ['approval_requests', 'entity_id'], ['departments', 'entity_id'], ['audit_log', 'company_id']] as const) await del(t, c)
  for (const id of cids) { try { const { data: f } = await svc.storage.from('attachments').list(id, { limit: 1000 }); if (f?.length) await svc.storage.from('attachments').remove(f.map((x: any) => `${id}/${x.name}`)) } catch {} }
  if (cids.length) { await svc.from('client_companies').delete().eq('client_id', clientId); const { count } = await svc.from('companies').delete({ count: 'exact' }).in('id', cids); counts.companies = count || 0 }
  // sign-ins that belonged only to this client (never a platform owner, never someone who is a member elsewhere)
  let usersRemoved = 0
  for (const uid of users as string[]) {
    const { data: still } = await svc.from('company_members').select('company_id').eq('user_id', uid).limit(1)
    const { data: own } = await svc.from('platform_owners').select('user_id').eq('user_id', uid).limit(1)
    if (still?.length || own?.length) continue
    await svc.from('user_profiles').delete().eq('id', uid)
    const { error } = await svc.auth.admin.deleteUser(uid); if (!error) usersRemoved++
  }
  counts.users = usersRemoved
  if (opts.deleteRecord) await svc.from('clients').delete().eq('id', clientId)
  else await svc.from('clients').update({ status: 'closed', purged_at: new Date().toISOString() }).eq('id', clientId)
  return counts
}
