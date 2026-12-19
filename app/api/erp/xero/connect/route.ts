import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { authorizeUrl, xeroAppConfigured } from '@/lib/xero'
import { signState } from '@/lib/erpcrypto'

export const dynamic = 'force-dynamic'
export const origin = (req: NextRequest) => process.env.NEXT_PUBLIC_SITE_URL || `${req.headers.get('x-forwarded-proto') || 'https'}://${req.headers.get('x-forwarded-host') || req.headers.get('host')}`

// GET ?company_id=: an Admin starts connecting this entity to Xero
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const base = origin(req)
  if (!user) return NextResponse.redirect(`${base}/login`)
  const cid = new URL(req.url).searchParams.get('company_id') || ''
  const svc = createServiceClient()
  const { data: m } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', cid).eq('is_active', true).maybeSingle()
  if (!(m?.roles || []).includes('ADMIN')) return NextResponse.redirect(`${base}/admin/entities?xero=forbidden`)
  if (!xeroAppConfigured()) return NextResponse.redirect(`${base}/admin/entities?xero=noapp`)
  const state = signState({ c: cid, u: user.id, exp: Date.now() + 10 * 60_000 })
  return NextResponse.redirect(authorizeUrl(`${base}/api/erp/xero/callback`, state))
}
