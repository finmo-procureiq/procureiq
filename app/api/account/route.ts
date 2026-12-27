import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'
import { addDays, notifyOwners } from '@/lib/billing'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function ctx(req: NextRequest, companyId: string) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { err: NextResponse.json({ error: 'Unauthenticated' }, { status: 401 }) }
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', companyId).eq('is_active', true).maybeSingle()
  if (!normaliseRoles(mem?.roles || []).includes('ADMIN')) return { err: NextResponse.json({ error: 'Admins only' }, { status: 403 }) }
  const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
  if (!link) return { err: NextResponse.json({ error: 'No account linked' }, { status: 400 }) }
  return { user, svc, clientId: link.client_id as string }
}
const flat = (rows: any[]) => (rows || []).map(r => { const o: any = {}; for (const k of Object.keys(r)) { let v = r[k]; if (v && typeof v === 'object') v = JSON.stringify(v); if (typeof v === 'string' && v.length > 32000) v = v.slice(0, 32000); o[k] = v } return o })

// GET ?companyId=            -> closure status
// GET ?companyId=&export=1   -> every entity's data as one Excel workbook (files attached to requests are not included)
export async function GET(req: NextRequest) {
  const u = new URL(req.url); const companyId = u.searchParams.get('companyId') || ''
  const c = await ctx(req, companyId); if ('err' in c) return c.err
  const { svc, clientId } = c
  if (u.searchParams.get('export') !== '1') {
    const { data: cl } = await svc.from('clients').select('name, status, closed_at, purge_after').eq('id', clientId).maybeSingle()
    return NextResponse.json({ name: cl?.name, status: cl?.status, closed_at: cl?.closed_at, purge_after: cl?.purge_after })
  }
  const { data: links } = await svc.from('client_companies').select('company_id').eq('client_id', clientId)
  const ids = (links || []).map((l: any) => l.company_id)
  const wb = XLSX.utils.book_new()
  const add = (name: string, rows: any[]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flat(rows).length ? flat(rows) : [{ note: 'No records' }]), name.slice(0, 31))
  const get = async (t: string, col: string, order = 'created_at') => (await svc.from(t).select('*').in(col, ids).order(order, { ascending: true }).limit(50000)).data || []
  add('Entities', ((await svc.from('companies').select('*').in('id', ids)).data || []))
  const mem = await get('company_members', 'company_id', 'invited_at')
  const { data: prof } = mem.length ? await svc.from('user_profiles').select('id, email, full_name').in('id', mem.map((m: any) => m.user_id)) : { data: [] as any[] }
  add('Users', mem.map((m: any) => ({ ...m, email: (prof || []).find((p: any) => p.id === m.user_id)?.email || '', name: (prof || []).find((p: any) => p.id === m.user_id)?.full_name || '' })))
  add('Suppliers', await get('suppliers', 'company_id'))
  add('Purchase orders', await get('purchase_orders', 'company_id'))
  add('Approval requests', await get('approval_requests', 'entity_id'))
  add('Approval steps', await get('approval_steps', 'company_id'))
  add('Payments', await get('payments', 'company_id'))
  add('Departments', await get('departments', 'entity_id'))
  add('Approval matrix', await get('approval_matrix', 'company_id'))
  add('Audit log', await get('audit_log', 'company_id'))
  add('Invoices to us', (await svc.from('client_invoices').select('*').eq('client_id', clientId).order('issued_on')).data || [])
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  await svc.from('audit_log').insert({ company_id: companyId, user_id: c.user.id, user_email: c.user.email, user_name: c.user.email, action: 'DATA_EXPORT', entity_type: 'organisation', entity_ref: clientId, severity: 'info' }).then(() => {}, () => {})
  return new NextResponse(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="procureiq-data-export.xlsx"', 'Cache-Control': 'no-store' } })
}

// POST { companyId, action: 'close', confirm: 'CLOSE' }: the Admin closes the account. Everything is frozen at once, the Admin can
// still download the data for 30 days, and after that the owner deletes it.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const c = await ctx(req, b.companyId || ''); if ('err' in c) return c.err
  const { svc, clientId, user } = c
  if (b.action !== 'close') return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  if (String(b.confirm || '').trim().toUpperCase() !== 'CLOSE') return NextResponse.json({ error: 'Type CLOSE to confirm' }, { status: 400 })
  const { data: cl } = await svc.from('clients').select('name, status').eq('id', clientId).maybeSingle()
  if (cl?.status === 'closed') return NextResponse.json({ ok: true, already: true })
  const today = new Date().toISOString().slice(0, 10)
  await svc.from('clients').update({ status: 'closed', suspended_reason: 'closed', closed_at: new Date().toISOString(), purge_after: addDays(today, 30) }).eq('id', clientId)
  await svc.from('audit_log').insert({ company_id: b.companyId, user_id: user.id, user_email: user.email, user_name: user.email, action: 'ACCOUNT_CLOSED', entity_type: 'organisation', entity_ref: clientId, severity: 'warning' }).then(() => {}, () => {})
  await notifyOwners(svc, 'A client closed their account', `${cl?.name || 'A client'} closed its ProcureIQ account (by ${user.email}). Its data can be deleted from Clients & Billing after 30 days. Any unpaid invoices stay payable.`)
  return NextResponse.json({ ok: true, purge_after: addDays(today, 30) })
}
