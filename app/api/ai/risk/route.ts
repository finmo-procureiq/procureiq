import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { riskFlags } from '@/lib/risk'

export const dynamic = 'force-dynamic'

// GET ?po_id=: risk flags and ledger suggestion for a request. Caller must be an active member of the request's entity.
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const poId = new URL(req.url).searchParams.get('po_id')
  if (!poId) return NextResponse.json({ error: 'po_id required' }, { status: 400 })
  const svc = createServiceClient()
  const { data: po } = await svc.from('purchase_orders').select('company_id').eq('id', poId).maybeSingle()
  if (!po) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', po.company_id).eq('is_active', true).maybeSingle()
  if (!mem) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  return NextResponse.json(await riskFlags(svc, poId))
}
