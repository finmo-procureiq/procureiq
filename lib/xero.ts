// Xero client for pushing approved requests as draft supplier bills (ACCPAY).
// OAuth 2.0 authorisation-code flow: an Admin connects each entity's Xero organisation once.
// App credentials come ONLY from env: XERO_CLIENT_ID, XERO_CLIENT_SECRET (and optional XERO_ACCOUNT_CODE_<ENTITYCODE>).
// Per-entity tokens live encrypted in public.erp_connections.
import { encrypt, decrypt } from './erpcrypto'

const TOKEN_URL = 'https://identity.xero.com/connect/token'
const AUTH_URL = 'https://login.xero.com/identity/connect/authorize'
const API = 'https://api.xero.com'
// Granular scopes (apps created on/after 2 March 2026 cannot use accounting.transactions)
export const XERO_SCOPES = 'offline_access accounting.invoices accounting.contacts accounting.attachments'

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

export async function listConnections(accessToken: string): Promise<any[]> {
  const r = await fetch(`${API}/connections`, { headers: { Authorization: `Bearer ${accessToken}` } })
  return r.ok ? r.json() : []
}

// Returns a valid access token + tenant id for an entity, refreshing (and re-saving the rotated refresh token) when needed.
export async function getAccess(svc: any, companyId: string): Promise<{ token: string; tenant: string }> {
  const { data: c } = await svc.from('erp_connections').select('*').eq('company_id', companyId).eq('provider', 'xero').maybeSingle()
  if (!c) throw new Error('Xero is not connected for this entity. An Admin can connect it on the Entities screen.')
  if (c.access_token && c.expires_at && new Date(c.expires_at).getTime() - Date.now() > 60_000) return { token: decrypt(c.access_token), tenant: c.tenant_id }
  let t
  try { t = await tokenCall({ grant_type: 'refresh_token', refresh_token: decrypt(c.refresh_token) }) }
  catch (e: any) { throw new Error('The Xero connection has expired or was revoked. An Admin needs to reconnect it. (' + e.message + ')') }
  await svc.from('erp_connections').update({
    refresh_token: encrypt(t.refresh_token), access_token: encrypt(t.access_token),
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), updated_at: new Date().toISOString(),
  }).eq('company_id', companyId).eq('provider', 'xero')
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
}

// Creates the bill as DRAFT so Finance reviews and approves it inside Xero.
export async function pushBill(svc: any, companyId: string, entityCode: string, b: BillInput): Promise<{ billId: string; number: string }> {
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

  const total = Number(b.amount || 0) + Number(b.taxAmount || 0)
  const accountCode = accountCodeFor(entityCode)
  const mk = (taxType?: string) => JSON.stringify({ Invoices: [{
    Type: 'ACCPAY', Status: 'DRAFT', Contact: { ContactID: contactId },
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
  return { billId: created.InvoiceID, number: created.InvoiceNumber }
}
