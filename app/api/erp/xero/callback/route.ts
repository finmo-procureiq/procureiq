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
    const multi = conns.length > 1
    const svc = createServiceClient()
    const { data: others } = await svc.from('erp_connections').select('tenant_id').eq('provider', 'xero').neq('company_id', st.c)
    const usedIds = new Set((others || []).map((o: any) => o.tenant_id))
    // One organisation picked -> use it. Several allowed at once -> provisional pick; the Admin chooses on the Entities screen.
    const c = multi ? (conns.find((x: any) => !usedIds.has(x.tenantId)) || conns[0]) : conns[0]
    if (!multi && usedIds.has(c.tenantId)) return done('duplicate')
    await svc.from('erp_connections').upsert({
      company_id: st.c, provider: 'xero', tenant_id: c.tenantId, tenant_name: c.tenantName || null,
      refresh_token: encrypt(t.refresh_token), access_token: encrypt(t.access_token),
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), connected_by: user.id, updated_at: new Date().toISOString(),
    }, { onConflict: 'company_id,provider' })
    await svc.from('audit_log').insert({ company_id: st.c, user_id: user.id, user_name: user.email, user_email: user.email, action: 'ERP_CONNECT', entity_type: 'company', entity_id: st.c, entity_ref: 'xero', new_values: { provider: 'xero', organisation: c.tenantName }, severity: 'info' })
    return done(multi ? 'pick' : 'connected')
  } catch { return done('failed') }
}
