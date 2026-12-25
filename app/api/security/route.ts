import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'

export const dynamic = 'force-dynamic'

async function ctx(companyId: string) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', companyId).eq('is_active', true).maybeSingle()
  if (!mem) return null
  const { data: link } = await svc.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
  return { user, svc, isAdmin: normaliseRoles(mem.roles || []).includes('ADMIN'), clientId: link?.client_id as string | undefined }
}

// GET ?companyId=: whether the organisation requires 2-step verification (and whether the caller may change it)
export async function GET(req: NextRequest) {
  const c = await ctx(new URL(req.url).searchParams.get('companyId') || '')
  if (!c) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  let required = false
  if (c.clientId) { const { data } = await c.svc.from('clients').select('require_2fa').eq('id', c.clientId).maybeSingle(); required = !!data?.require_2fa }
  return NextResponse.json({ required, canChange: c.isAdmin && !!c.clientId })
}

// POST { companyId, required }: an Admin switches the organisation-wide requirement on or off
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const c = await ctx(b.companyId || '')
  if (!c || !c.isAdmin || !c.clientId) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  await c.svc.from('clients').update({ require_2fa: !!b.required }).eq('id', c.clientId)
  await c.svc.from('audit_log').insert({ company_id: b.companyId, user_id: c.user.id, user_email: c.user.email, user_name: c.user.email, action: 'MFA_POLICY', entity_type: 'organisation', entity_ref: c.clientId, new_values: { required: !!b.required }, severity: 'warning' }).then(() => {}, () => {})
  return NextResponse.json({ ok: true })
}
