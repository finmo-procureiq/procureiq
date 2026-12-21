import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'

// POST { name, code, currency, country }: an Admin adds an entity. It is automatically attached to the Admin's own client
// account (so usage and billing include it) and the Admin is given access to it.
export async function POST(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  const name = String(b.name || '').trim(), code = String(b.code || '').trim().toUpperCase()
  if (!name || !code) return NextResponse.json({ error: 'Name and code are required' }, { status: 400 })
  const svc = createServiceClient()
  const { data: mems } = await svc.from('company_members').select('company_id, roles').eq('user_id', user.id).eq('is_active', true)
  const adminMems = (mems || []).filter((m: any) => normaliseRoles(m.roles || []).includes('ADMIN'))
  if (!adminMems.length) return NextResponse.json({ error: 'Admins only' }, { status: 403 })
  const { data: links } = await svc.from('client_companies').select('client_id, company_id').in('company_id', adminMems.map((m: any) => m.company_id))
  const clientId = links?.[0]?.client_id || null
  const model = adminMems.find((m: any) => m.company_id === links?.[0]?.company_id) || adminMems[0]

  const { data: co, error } = await svc.from('companies').insert({ name, code, currency: b.currency || 'INR', country: b.country || null, is_active: true }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  if (clientId) await svc.from('client_companies').insert({ client_id: clientId, company_id: co.id })
  await svc.from('company_members').upsert({ user_id: user.id, company_id: co.id, roles: model.roles, is_active: true }, { onConflict: 'user_id,company_id' })
  return NextResponse.json({ ...co, linked_to_client: !!clientId })
}
