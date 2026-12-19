import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { getAccess, listConnections } from '@/lib/xero'

export const dynamic = 'force-dynamic'

async function admin(cid: string) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const svc = createServiceClient()
  const { data: m } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', cid).eq('is_active', true).maybeSingle()
  return (m?.roles || []).includes('ADMIN') ? { user, svc } : null
}

// An entity with no connection of its own can borrow the Xero login another entity already holds.
async function source(svc: any, cid: string) {
  const { data: own } = await svc.from('erp_connections').select('company_id').eq('company_id', cid).eq('provider', 'xero').maybeSingle()
  if (own) return cid
  const { data: any1 } = await svc.from('erp_connections').select('company_id').eq('provider', 'xero').limit(1).maybeSingle()
  return any1?.company_id || ''
}

// GET ?company_id=: the Xero organisations this entity's connection can see, and which entity already uses each
export async function GET(req: NextRequest) {
  const cid = new URL(req.url).searchParams.get('company_id') || ''
  const a = await admin(cid); if (!a) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  try {
    const src = await source(a.svc, cid); if (!src) return NextResponse.json({ error: 'No Xero login is connected yet' }, { status: 400 })
    const { token, tenant: srcTenant } = await getAccess(a.svc, src)
    const tenant = src === cid ? srcTenant : ''
    const conns = await listConnections(token)
    const { data: used } = await a.svc.from('erp_connections').select('company_id, tenant_id').eq('provider', 'xero').neq('company_id', cid)
    const usedBy = new Set((used || []).map((u: any) => u.tenant_id))
    return NextResponse.json({ current: tenant, orgs: conns.map((c: any) => ({ id: c.tenantId, name: c.tenantName, usedByOther: usedBy.has(c.tenantId) })) })
  } catch (e: any) { return NextResponse.json({ error: String(e?.message || e).slice(0, 200) }, { status: 502 }) }
}

// POST { company_id, tenant_id }: choose which Xero organisation this entity pushes to
export async function POST(req: NextRequest) {
  const { company_id, tenant_id } = await req.json().catch(() => ({}))
  const a = await admin(company_id || ''); if (!a) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  try {
    const src = await source(a.svc, company_id); if (!src) return NextResponse.json({ error: 'No Xero login is connected yet' }, { status: 400 })
    const { token } = await getAccess(a.svc, src)
    const org = (await listConnections(token)).find((c: any) => c.tenantId === tenant_id)
    if (!org) return NextResponse.json({ error: 'That organisation is not available to this connection' }, { status: 400 })
    const { data: clash } = await a.svc.from('erp_connections').select('company_id').eq('provider', 'xero').eq('tenant_id', tenant_id).neq('company_id', company_id).limit(1)
    if (clash?.length) return NextResponse.json({ error: 'That organisation is already used by another entity' }, { status: 409 })
    if (src === company_id) {
      await a.svc.from('erp_connections').update({ tenant_id, tenant_name: org.tenantName || null, updated_at: new Date().toISOString() }).eq('company_id', company_id).eq('provider', 'xero')
    } else {
      const { data: row } = await a.svc.from('erp_connections').select('refresh_token, access_token, expires_at').eq('company_id', src).eq('provider', 'xero').maybeSingle()
      await a.svc.from('erp_connections').insert({ company_id, provider: 'xero', tenant_id, tenant_name: org.tenantName || null, refresh_token: row.refresh_token, access_token: row.access_token, expires_at: row.expires_at, connected_by: a.user.id, updated_at: new Date().toISOString() })
    }
    await a.svc.from('audit_log').insert({ company_id, user_id: a.user.id, user_name: a.user.email, user_email: a.user.email, action: 'ERP_CONNECT', entity_type: 'company', entity_id: company_id, entity_ref: 'xero', new_values: { provider: 'xero', organisation: org.tenantName }, severity: 'info' })
    return NextResponse.json({ ok: true, name: org.tenantName })
  } catch (e: any) { return NextResponse.json({ error: String(e?.message || e).slice(0, 200) }, { status: 502 }) }
}
