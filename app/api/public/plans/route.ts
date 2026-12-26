import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Public: plan names, limits and prices for the sign-up pages. Contains nothing about any client.
export async function GET() {
  const svc = createServiceClient()
  const { data: plans } = await svc.from('plans').select('id, name, max_entities, max_users, price_monthly').eq('is_active', true).order('price_monthly')
  const { data: pr } = await svc.from('plan_prices').select('plan_id, currency, price_monthly, extra_user_price, extra_entity_price').in('currency', ['INR', 'USD'])
  return NextResponse.json({ plans: (plans || []).map((p: any) => ({ id: p.id, name: p.name, max_entities: p.max_entities, max_users: p.max_users,
    prices: Object.fromEntries((pr || []).filter((r: any) => r.plan_id === p.id).map((r: any) => [r.currency, { price_monthly: r.price_monthly, extra_user_price: r.extra_user_price, extra_entity_price: r.extra_entity_price }])) })) })
}
