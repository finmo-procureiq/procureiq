import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { exchangeCode, listConnections, authEventId } from '@/lib/xero'
import { encrypt, verifyState } from '@/lib/erpcrypto'

export const dynamic = 'force-dynamic'
const origin = (req: NextRequest) => process.env.NEXT_PUBLIC_SITE_URL || `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('x-forwarded-host') || req.headers.get('host')}`

export async function GET(req: NextRequest) {
  const base = origin(req)
  const done = (r: string) => NextResponse.redirect(`${base}/admin/entities?xero=${r}`)
  const sp = new URL(req.url).searchParams
  if (sp.get('error')) return done('denied')
  const st = verifyState<{ c: string; u: string; exp: number }>(sp.get('state') || '')
  const code = sp.get('code')
  if (!st || !code || st.exp < Date.now()) return done('badstate')

  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.id !== st.u) return done('badstate')

  try {
    const t = await exchangeCode(code, `${base}/api/erp/xero/callback`)
    // Only the organisation(s) chosen in THIS authorisation; fall back to the most recently updated one.
    let conns = await listConnections(t.access_token, authEventId(t.access_token))
    if (!conns.length) conns = await listConnections(t.access_token)
    if (!conns.length) return done('noorg')
    if (conns.length > 1) conns = [...conns].sort((a, b) => String(b.updatedDateUtc || b.createdDateUtc).localeCompare(String(a.updatedDateUtc || a.createdDateUtc)))
    const c = conns[0]
    const svc = createServiceClient()
    // One Xero organisation must belong to exactly one entity
    const { data: clash } = await svc.from('erp_connections').select('company_id').eq('provider', 'xero').eq('tenant_id', c.tenantId).neq('company_id', st.c).limit(1)
    if (clash?.length) return done('duplicate')
    await svc.from('erp_connections').upsert({
      company_id: st.c, provider: 'xero', tenant_id: c.tenantId, tenant_name: c.tenantName || null,
      refresh_token: encrypt(t.refresh_token), access_token: encrypt(t.access_token),
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), connected_by: user.id, updated_at: new Date().toISOString(),
    }, { onConflict: 'company_id,provider' })
    await svc.from('audit_log').insert({ company_id: st.c, user_id: user.id, user_name: user.email, user_email: user.email, action: 'ERP_CONNECT', entity_type: 'company', entity_id: st.c, entity_ref: 'xero', new_values: { provider: 'xero', organisation: c.tenantName }, severity: 'info' })
    return done('connected')
  } catch { return done('failed') }
}
