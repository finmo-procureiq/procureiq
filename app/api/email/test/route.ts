import { NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'

// Admin-only email check. Open  /api/email/test  while logged in as an Admin:
// sends one test email to YOUR OWN address and shows exactly what Resend answered.
export async function GET() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const { data: mem } = await createServiceClient()
    .from('company_members').select('roles').eq('user_id', user.id).eq('is_active', true)
  const isAdmin = (mem || []).some((m: any) => (m.roles || []).includes('ADMIN'))
  if (!isAdmin) return NextResponse.json({ error: 'Admins only' }, { status: 403 })

  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev'
  const hasKey = !!process.env.RESEND_API_KEY
  if (!hasKey) return NextResponse.json({ ok: false, problem: 'RESEND_API_KEY is not set in Render environment variables.' })

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [user.email], subject: '[ProcureIQ] Email test', html: '<p>If you can read this, ProcureIQ email is working.</p>' }),
  })
  const result = await res.json().catch(() => ({}))
  return NextResponse.json({
    ok: res.ok, from, sent_to: user.email, resend_response: result,
    hint: res.ok
      ? (from.includes('resend.dev') ? 'Sent. NOTE: with onboarding@resend.dev Resend only delivers to the Resend account owner — other users will NOT receive emails until you verify a domain and set EMAIL_FROM.' : 'Sent from your own domain — everyone can receive.')
      : 'Failed — the resend_response above says why.',
  })
}
