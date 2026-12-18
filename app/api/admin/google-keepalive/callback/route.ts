import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { publicOrigin, KEEPALIVE_CALLBACK_PATH } from '@/lib/keepalive'

export async function GET(request: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  const svc = createServiceClient()
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('is_active', true)
  if (!(mem || []).some((m: any) => (m.roles || []).includes('ADMIN')))
    return NextResponse.json({ error: 'Admins only' }, { status: 403 })

  const sp = request.nextUrl.searchParams
  if (sp.get('error')) return NextResponse.json({ ok: false, google_error: sp.get('error') })
  if (!sp.get('code') || !sp.get('state') || sp.get('state') !== request.cookies.get('ka_state')?.value)
    return NextResponse.json({ ok: false, error: 'Invalid or expired state. Start again from /api/admin/google-keepalive/connect' }, { status: 400 })

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: sp.get('code')!,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: publicOrigin(request) + KEEPALIVE_CALLBACK_PATH,
      grant_type: 'authorization_code',
    }),
  })
  const tok = await tokenRes.json().catch(() => ({}))
  if (!tokenRes.ok || !tok.refresh_token)
    return NextResponse.json({ ok: false, error: tok.error_description || tok.error || 'Google returned no refresh token' }, { status: 400 })

  const { error } = await svc.from('google_keepalive').upsert({
    id: 1, refresh_token: tok.refresh_token, connected_by: user.email,
    connected_at: new Date().toISOString(), last_ok_at: new Date().toISOString(), last_status: 'connected',
  })
  if (error) return NextResponse.json({ ok: false, error: error.message + ' (did you run migration 007?)' }, { status: 500 })

  const res = NextResponse.json({ ok: true, message: 'Keep-alive connected. The weekly job can now keep the Google OAuth client active.' })
  res.cookies.delete('ka_state')
  return res
}
