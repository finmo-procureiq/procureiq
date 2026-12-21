import { NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'

// Entities the signed-in user belongs to (platform owners see all). Never list other clients' entities.
export async function GET() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const svc = createServiceClient()
  const { data: owner } = await svc.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle()
  let q = svc.from('companies').select('id, name, code, currency, country, is_active').eq('is_active', true).order('name')
  if (!owner) {
    const { data: mem } = await svc.from('company_members').select('company_id').eq('user_id', user.id).eq('is_active', true)
    const ids = (mem || []).map((m: any) => m.company_id)
    if (!ids.length) return NextResponse.json([])
    q = q.in('id', ids)
  }
  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
