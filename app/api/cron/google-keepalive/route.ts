import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'

// Called weekly by GitHub Actions with  Authorization: Bearer <CRON_SECRET>.
// Exchanges the stored refresh token with Google, which counts as real use of the OAuth client.
function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const got = Buffer.from(request.headers.get('authorization') || '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

async function run(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const svc = createServiceClient()
  const { data: row } = await svc.from('google_keepalive').select('refresh_token').eq('id', 1).maybeSingle()
  if (!row?.refresh_token) return NextResponse.json({ ok: false, error: 'Not connected yet' }, { status: 409 })

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: row.refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  const body = await res.json().catch(() => ({}))
  const ok = res.ok && !!body.access_token
  await svc.from('google_keepalive').update({
    last_status: ok ? 'ok' : `failed: ${body.error || res.status}`,
    ...(ok ? { last_ok_at: new Date().toISOString() } : {}),
  }).eq('id', 1)
  // Never return tokens.
  return NextResponse.json({ ok, status: ok ? 'ok' : (body.error || res.status) }, { status: ok ? 200 : 502 })
}

export const GET = run
export const POST = run
