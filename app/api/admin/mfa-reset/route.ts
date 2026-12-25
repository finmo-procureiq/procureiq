import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'

// POST { user_id }: an Admin of one of the user's entities (or the platform owner) removes the user's authenticator,
// for example after a lost phone. The user sets 2-step verification up again.
export async function POST(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const { user_id } = await req.json().catch(() => ({}))
  if (!user_id) return NextResponse.json({ error: 'user_id required' }, { status: 400 })
  const svc = createServiceClient()
  const { data: own } = await svc.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle()
  if (!own) {
    const { data: mine } = await svc.from('company_members').select('company_id, roles').eq('user_id', user.id).eq('is_active', true)
    const adminCos = (mine || []).filter((m: any) => normaliseRoles(m.roles || []).includes('ADMIN')).map((m: any) => m.company_id)
    const { data: theirs } = adminCos.length ? await svc.from('company_members').select('company_id').eq('user_id', user_id).in('company_id', adminCos).limit(1) : { data: [] as any[] }
    if (!theirs?.length) return NextResponse.json({ error: 'You can only reset users in your own entities' }, { status: 403 })
  }
  const { data: list, error } = await svc.auth.admin.mfa.listFactors({ userId: user_id })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  let removed = 0
  for (const f of list?.factors || []) { const r = await svc.auth.admin.mfa.deleteFactor({ id: f.id, userId: user_id }); if (!r.error) removed++ }
  await svc.from('audit_log').insert({ user_id: user.id, user_email: user.email, user_name: user.email, action: 'MFA_RESET', entity_type: 'user', entity_ref: user_id, new_values: { removed }, severity: 'warning' }).then(() => {}, () => {})
  return NextResponse.json({ ok: true, removed })
}
