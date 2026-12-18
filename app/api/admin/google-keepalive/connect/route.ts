import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { publicOrigin, KEEPALIVE_CALLBACK_PATH } from '@/lib/keepalive'

// Admin-only, one-time. Open while logged in as Admin: sends you to Google to grant
// "offline" access so the weekly keep-alive job can use the OAuth client.
export async function GET(request: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const { data: mem } = await createServiceClient()
    .from('company_members').select('roles').eq('user_id', user.id).eq('is_active', true)
  if (!(mem || []).some((m: any) => (m.roles || []).includes('ADMIN')))
    return NextResponse.json({ error: 'Admins only' }, { status: 403 })

  const clientId = process.env.GOOGLE_CLIENT_ID
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET)
    return NextResponse.json({ error: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Render first.' }, { status: 500 })

  const origin = publicOrigin(request)
  const state = randomBytes(16).toString('hex')
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', origin + KEEPALIVE_CALLBACK_PATH)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email')
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('state', state)
  const res = NextResponse.redirect(url.toString())
  res.cookies.set('ka_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 })
  return res
}
