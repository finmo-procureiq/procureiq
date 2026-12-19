// Minimal Xero Accounting API client for pushing approved requests as supplier bills (ACCPAY).
// Uses a Xero "Custom Connection" per entity (client-credentials grant, single Xero organisation).
// Credentials come ONLY from environment variables, never the database:
//   XERO_<ENTITYCODE>_CLIENT_ID, XERO_<ENTITYCODE>_CLIENT_SECRET   e.g. XERO_FTSG_CLIENT_ID
//   XERO_<ENTITYCODE>_ACCOUNT_CODE (optional default expense account code for the bill line)
const TOKEN_URL = 'https://identity.xero.com/connect/token'
const API = 'https://api.xero.com'

export function xeroEnv(code: string) {
  const k = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return {
    clientId: process.env[`XERO_${k}_CLIENT_ID`] || '',
    clientSecret: process.env[`XERO_${k}_CLIENT_SECRET`] || '',
    accountCode: process.env[`XERO_${k}_ACCOUNT_CODE`] || '',
  }
}
export function xeroConfigured(code: string) { const e = xeroEnv(code); return !!(e.clientId && e.clientSecret) }

async function token(code: string): Promise<string> {
  const { clientId, clientSecret } = xeroEnv(code)
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64') },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'accounting.transactions accounting.contacts accounting.attachments' }),
  })
  const j: any = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) throw new Error(`Xero sign-in failed (${res.status}): ${j.error_description || j.error || 'check client id/secret and scopes'}`)
  return j.access_token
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
  poId: string; poNumber: string; title: string; description?: string; department?: string
  supplierName: string; supplierEmail?: string; supplierTaxNo?: string
  amount: number; taxAmount?: number; currency: string; dueDate: string; date: string
  invoiceRef?: string
}

// Creates the bill as DRAFT so Finance reviews and approves it inside Xero. Returns Xero's InvoiceID.
export async function pushBill(entityCode: string, b: BillInput): Promise<{ billId: string; number: string }> {
  const tok = await token(entityCode)
  const conns: any[] = await fetch(`${API}/connections`, { headers: { Authorization: `Bearer ${tok}` } }).then(r => r.json())
  const tenant = conns?.[0]?.tenantId
  if (!tenant) throw new Error('No Xero organisation is connected to this app')

  // 1. Find or create the supplier contact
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

  // 2. Create the bill (ACCPAY) as DRAFT; idempotency key stops duplicates if a retry happens
  const total = Number(b.amount || 0) + Number(b.taxAmount || 0)
  const { accountCode } = xeroEnv(entityCode)
  const inv = await xfetch(tok, tenant, '/api.xro/2.0/Invoices', {
    method: 'POST', idem: `procureiq-${b.poId}`,
    body: JSON.stringify({ Invoices: [{
      Type: 'ACCPAY', Status: 'DRAFT', Contact: { ContactID: contactId },
      Date: b.date, DueDate: b.dueDate, InvoiceNumber: b.invoiceRef || b.poNumber, Reference: b.poNumber,
      CurrencyCode: b.currency, LineAmountTypes: 'NoTax',
      LineItems: [{ Description: [b.title, b.department ? `Dept: ${b.department}` : '', `ProcureIQ ${b.poNumber}`].filter(Boolean).join(' · '), Quantity: 1, UnitAmount: total, ...(accountCode ? { AccountCode: accountCode } : {}) }],
    }] }),
  })
  const created = inv?.Invoices?.[0]
  if (!created?.InvoiceID) throw new Error('Xero did not return a bill ID')
  return { billId: created.InvoiceID, number: created.InvoiceNumber }
}
