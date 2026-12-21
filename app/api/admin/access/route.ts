import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { ROUTE_ACCESS, SCREENS, ROLE_LIST, normaliseRoles } from '@/lib/access'

export const dynamic = 'force-dynamic'

async function adminUser() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const svc = createServiceClient()
  const { data } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('is_active', true)
  const roles = normaliseRoles((data || []).flatMap((m: any) => m.roles || []))
  return roles.includes('ADMIN') ? { user, svc } : null
}

// GET: defaults, current overrides and everyone's roles (Admin only)
export async function GET() {
  const a = await adminUser()
  if (!a) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  const { svc } = a
  const { data: overrides } = await svc.from('access_overrides').select('scope, subject, route, allowed')
  const { data: members } = await svc.from('company_members').select('user_id, roles').eq('is_active', true)
  const roleMap: Record<string, Set<string>> = {}
  for (const m of members || []) { roleMap[m.user_id] = roleMap[m.user_id] || new Set(); normaliseRoles(m.roles || []).forEach(r => roleMap[m.user_id].add(r)) }
  const ids = Object.keys(roleMap)
  const { data: profiles } = ids.length ? await svc.from('user_profiles').select('id, full_name, email').in('id', ids) : { data: [] as any[] }
  const users = (profiles || []).map((p: any) => ({ id: p.id, name: p.full_name || p.email, email: p.email, roles: Array.from(roleMap[p.id] || []) }))
    .sort((x: any, y: any) => String(x.name).localeCompare(String(y.name)))
  const defaults: Record<string, string[]> = {}
  for (const s of SCREENS) defaults[s.route] = [...(ROUTE_ACCESS[s.route] || [])]
  return NextResponse.json({ screens: SCREENS, roles: ROLE_LIST, defaults, overrides: overrides || [], users })
}

// POST { scope: 'role'|'user', subject, route, allowed: boolean | null }  (null = back to default)
export async function POST(req: NextRequest) {
  const a = await adminUser()
  if (!a) return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  const { scope, subject, route, allowed } = await req.json().catch(() => ({}))
  if (!['role', 'user'].includes(scope) || !subject || !SCREENS.some(s => s.route === route))
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  if (scope === 'role' && (subject === 'ADMIN' || !(ROLE_LIST as readonly string[]).includes(subject)))
    return NextResponse.json({ error: 'Admin access cannot be changed' }, { status: 400 })
  if (scope === 'user' && subject === a.user.id && allowed === false)
    return NextResponse.json({ error: 'You cannot remove your own access' }, { status: 400 })
  const { svc } = a
  if (allowed === null) {
    await svc.from('access_overrides').delete().eq('scope', scope).eq('subject', subject).eq('route', route)
  } else if (typeof allowed === 'boolean') {
    const { error } = await svc.from('access_overrides').upsert({ scope, subject, route, allowed, updated_by: a.user.id, updated_at: new Date().toISOString() }, { onConflict: 'scope,subject,route' })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  } else return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  await svc.from('audit_log').insert({ user_id: a.user.id, user_email: a.user.email, user_name: a.user.email, action: 'ACCESS_CHANGE', entity_type: 'access', entity_ref: `${scope}:${subject}`, new_values: { route, allowed }, severity: 'warning' }).then(() => {}, () => {})
  return NextResponse.json({ ok: true })
}
