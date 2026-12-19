// Xero client for pushing approved requests as draft supplier bills (ACCPAY).
// OAuth 2.0 authorisation-code flow: an Admin connects each entity's Xero organisation once.
// App credentials come ONLY from env: XERO_CLIENT_ID, XERO_CLIENT_SECRET (and optional XERO_ACCOUNT_CODE_<ENTITYCODE>).
// Per-entity tokens live encrypted in public.erp_connections.
import { encrypt, decrypt } from './erpcrypto'

const TOKEN_URL = 'https://identity.xero.com/connect/token'
const AUTH_URL = 'https://login.xero.com/identity/connect/authorize'
const API = 'https://api.xero.com'
// Granular scopes (apps created on/after 2 March 2026 cannot use accounting.transactions)
export const XERO_SCOPES = 'offline_access accounting.invoices accounting.contacts accounting.attachments accounting.settings.read'

export const xeroAppConfigured = () => !!(process.env.XERO_CLIENT_ID && process.env.XERO_CLIENT_SECRET)
const basic = () => 'Basic ' + Buffer.from(`${process.env.XERO_CLIENT_ID}:${process.env.XERO_CLIENT_SECRET}`).toString('base64')
export const accountCodeFor = (code: string) => process.env[`XERO_ACCOUNT_CODE_${(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`] || ''

export function authorizeUrl(redirectUri: string, state: string) {
  const q = new URLSearchParams({ response_type: 'code', client_id: process.env.XERO_CLIENT_ID || '', redirect_uri: redirectUri, scope: XERO_SCOPES, state })
  return `${AUTH_URL}?${q.toString()}`
}

async function tokenCall(body: Record<string, string>) {
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: basic() }, body: new URLSearchParams(body) })
  const j: any = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) throw new Error(`Xero sign-in failed (${res.status}): ${j.error_description || j.error || 'unknown'}`)
  return j as { access_token: string; refresh_token: string; expires_in: number }
}
export const exchangeCode = (code: string, redirectUri: string) => tokenCall({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })

// The id of the authorisation just completed (claim in the access token), so we only see the organisation picked in THAT consent.
export function authEventId(accessToken: string): string {
  try { return JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64').toString('utf8')).authentication_event_id || '' } catch { return '' }
}
export async function listConnections(accessToken: string, authEvent?: string): Promise<any[]> {
  const r = await fetch(`${API}/connections${authEvent ? `?authEventId=${encodeURIComponent(authEvent)}` : ''}`, { headers: { Authorization: `Bearer ${accessToken}` } })
  return r.ok ? r.json() : []
}

// Returns a valid access token + tenant id for an entity, refreshing (and re-saving the rotated refresh token) when needed.
export async function getAccess(svc: any, companyId: string): Promise<{ token: string; tenant: string }> {
  const { data: c } = await svc.from('erp_connections').select('*').eq('company_id', companyId).eq('provider', 'xero').maybeSingle()
  if (!c) throw new Error('Xero is not connected for this entity. An Admin can connect it on the Entities screen.')
  if (c.access_token && c.expires_at && new Date(c.expires_at).getTime() - Date.now() > 60_000) return { token: decrypt(c.access_token), tenant: c.tenant_id }
  const oldRefresh = decrypt(c.refresh_token)
  let t
  try { t = await tokenCall({ grant_type: 'refresh_token', refresh_token: oldRefresh }) }
  catch (e: any) { throw new Error('The Xero connection has expired or was revoked. An Admin needs to reconnect it. (' + e.message + ')') }
  // Entities that share one Xero login share one rotating refresh token: update every row holding the old one.
  const { data: rows } = await svc.from('erp_connections').select('company_id, refresh_token').eq('provider', 'xero')
  for (const r of rows || []) {
    let same = r.company_id === companyId
    if (!same) { try { same = decrypt(r.refresh_token) === oldRefresh } catch {} }
    if (same) await svc.from('erp_connections').update({
      refresh_token: encrypt(t.refresh_token), access_token: encrypt(t.access_token),
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), updated_at: new Date().toISOString(),
    }).eq('company_id', r.company_id).eq('provider', 'xero')
  }
  return { token: t.access_token, tenant: c.tenant_id }
}

// Keeps refresh tokens alive (they lapse after 60 days unused). Called from the existing scheduled job.
export async function keepXeroAlive(svc: any): Promise<number> {
  if (!xeroAppConfigured()) return 0
  const { data } = await svc.from('erp_connections').select('company_id, updated_at').eq('provider', 'xero')
  let n = 0
  for (const c of data || []) {
    if (Date.now() - new Date(c.updated_at).getTime() < 10 * 86400000) continue
    try { await getAccess(svc, c.company_id); await svc.from('erp_connections').update({ expires_at: new Date(0).toISOString() }).eq('company_id', c.company_id).eq('provider', 'xero'); n++ } catch {}
  }
  return n
}

async function xfetch(tok: string, tenant: string, path: string, init: RequestInit & { idem?: string } = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${tok}`, 'xero-tenant-id': tenant, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.idem ? { 'Idempotency-Key': init.idem } : {}), ...(init.headers || {}) },
  })
  const text = await res.text()
  let j: any = {}; try { j = JSON.parse(text) } catch {}
  if (!res.ok) {
    const msgs = (j?.Elements || []).flatMap((e: any) => (e.ValidationErrors || []).map((v: any) => v.Message)).join('; ')
    throw new Error(`Xero ${res.status}: ${msgs || j?.Message || j?.Detail || text.slice(0, 200)}`)
  }
  return j
}

export type BillInput = {
  poId: string; poNumber: string; title: string; department?: string
  supplierName: string; supplierEmail?: string; supplierTaxNo?: string
  amount: number; taxAmount?: number; currency: string; dueDate: string; date: string; invoiceRef?: string
  accountCode?: string
  status?: 'DRAFT' | 'AUTHORISED'
  attachments?: { name: string; mime: string; bytes: Buffer }[]
}

// Chart of accounts for an entity's Xero organisation (active accounts that bills can be coded to).
export async function listAccounts(svc: any, companyId: string) {
  const { token, tenant } = await getAccess(svc, companyId)
  const j = await xfetch(token, tenant, '/api.xro/2.0/Accounts?where=' + encodeURIComponent('Status=="ACTIVE"'))
  const ok = new Set(['EXPENSE', 'DIRECTCOSTS', 'OVERHEADS', 'FIXED', 'CURRENT', 'INVENTORY', 'PREPAYMENT', 'NONCURRENT', 'DEPRECIATN'])
  return (j?.Accounts || [])
    .filter((a: any) => a.Code && ok.has(a.Type) && !a.IsSystemAccount && !a.EnablePaymentsToAccount)
    .map((a: any) => ({ code: a.Code, name: a.Name, type: a.Type }))
    .sort((a: any, b: any) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }))
}

async function attach(tok: string, tenant: string, invoiceId: string, f: { name: string; mime: string; bytes: Buffer }) {
  const res = await fetch(`${API}/api.xro/2.0/Invoices/${invoiceId}/Attachments/${encodeURIComponent(f.name)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}`, 'xero-tenant-id': tenant, 'Content-Type': f.mime || 'application/octet-stream', 'Content-Length': String(f.bytes.length), Accept: 'application/json' },
    body: new Uint8Array(f.bytes),
  })
  if (!res.ok) throw new Error(`${f.name}: Xero ${res.status} ${(await res.text()).slice(0, 120)}`)
}

// Creates the bill (DRAFT or AUTHORISED = awaiting payment) coded to the chosen ledger account, then attaches the ProcureIQ documents.
export async function pushBill(svc: any, companyId: string, entityCode: string, b: BillInput): Promise<{ billId: string; number: string; attached: number; attachErrors: string[] }> {
  const { token: tok, tenant } = await getAccess(svc, companyId)

  const nm = b.supplierName.replace(/"/g, '')
  const found = await xfetch(tok, tenant, `/api.xro/2.0/Contacts?where=${encodeURIComponent(`Name=="${nm}"`)}`)
  let contactId: string | undefined = found?.Contacts?.[0]?.ContactID
  if (!contactId) {
    const created = await xfetch(tok, tenant, '/api.xro/2.0/Contacts', {
      method: 'POST', body: JSON.stringify({ Contacts: [{ Name: b.supplierName, EmailAddress: b.supplierEmail || undefined, TaxNumber: b.supplierTaxNo || undefined, IsSupplier: true }] }),
    })
    contactId = created?.Contacts?.[0]?.ContactID
  }
  if (!contactId) throw new Error('Could not find or create the supplier in Xero')

  // Xero treats a bill with the same supplier + number as an UPDATE of the existing one, so stop if it is already there.
  const invNo = (b.invoiceRef || b.poNumber).replace(/"/g, '')
  const dup = await xfetch(tok, tenant, '/api.xro/2.0/Invoices?where=' + encodeURIComponent(`Type=="ACCPAY" AND Contact.ContactID==Guid("${contactId}") AND InvoiceNumber=="${invNo}"`)).catch(() => null)
  const ex = dup?.Invoices?.[0]
  if (ex) throw new Error(`Xero already has a bill numbered ${ex.InvoiceNumber} for ${b.supplierName} (status ${ex.Status}${ex.AmountPaid ? ', ' + ex.AmountPaid + ' paid' : ''}). Not pushed, to avoid changing it. If it is the same bill, no push is needed; otherwise change the invoice number on the request.`)
  const total = Number(b.amount || 0) + Number(b.taxAmount || 0)
  const accountCode = b.accountCode || accountCodeFor(entityCode)
  const mk = (taxType?: string) => JSON.stringify({ Invoices: [{
    Type: 'ACCPAY', Status: b.status || 'DRAFT', Contact: { ContactID: contactId },
    Date: b.date, DueDate: b.dueDate, InvoiceNumber: b.invoiceRef || b.poNumber, Reference: b.poNumber,
    CurrencyCode: b.currency, LineAmountTypes: 'NoTax',
    LineItems: [{ Description: [b.title, b.department ? `Dept: ${b.department}` : '', `ProcureIQ ${b.poNumber}`].filter(Boolean).join(' · '), Quantity: 1, UnitAmount: total, ...(accountCode ? { AccountCode: accountCode } : {}), ...(taxType ? { TaxType: taxType } : {}) }],
  }] })
  let inv: any
  try {
    inv = await xfetch(tok, tenant, '/api.xro/2.0/Invoices', { method: 'POST', idem: `procureiq-${b.poId}`, body: mk() })
  } catch (e: any) {
    // Some regions (e.g. Australia) have no 'NONE' tax code: retry with the region's no-tax code.
    if (!/TaxType/i.test(String(e?.message || e))) throw e
    let last: any = e
    for (const t of ['BASEXCLUDED', 'EXEMPTEXPENSES', 'INPUT']) {
      try { inv = await xfetch(tok, tenant, '/api.xro/2.0/Invoices', { method: 'POST', idem: `procureiq-${b.poId}-${t}`, body: mk(t) }); last = null; break } catch (e2) { last = e2 }
    }
    if (last) throw last
  }
  const created = inv?.Invoices?.[0]
  if (!created?.InvoiceID) throw new Error('Xero did not return a bill ID')
  const attachErrors: string[] = []; let attached = 0
  for (const f of b.attachments || []) { try { await attach(tok, tenant, created.InvoiceID, f); attached++ } catch (e: any) { attachErrors.push(String(e?.message || e).slice(0, 160)) } }
  return { billId: created.InvoiceID, number: created.InvoiceNumber, attached, attachErrors }
}

// Documents attached to a request in ProcureIQ (storage: attachments/purchase_orders/<poId>/<timestamp>_<name>).
const MIME: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', csv: 'text/csv', txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
export async function loadPoAttachments(svc: any, poId: string, withBytes: boolean) {
  const dir = `purchase_orders/${poId}`
  const { data: files } = await svc.storage.from('attachments').list(dir, { limit: 50 })
  const out: { name: string; mime: string; size: number; bytes?: Buffer }[] = []
  for (const f of (files || []).filter((x: any) => x.name && x.id)) {
    const name = String(f.name).replace(/^\d+_/, '')
    const mime = MIME[name.split('.').pop()?.toLowerCase() || ''] || 'application/octet-stream'
    const size = Number(f.metadata?.size || 0)
    if (!withBytes) { out.push({ name, mime, size }); continue }
    const { data, error } = await svc.storage.from('attachments').download(`${dir}/${f.name}`)
    if (error || !data) throw new Error(`Could not read attachment ${name} from ProcureIQ`)
    out.push({ name, mime, size, bytes: Buffer.from(await data.arrayBuffer()) })
  }
  return out
}
