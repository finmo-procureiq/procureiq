import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Public contact form -> saved in the database and emailed to the owner.
// Recipient comes ONLY from CONTACT_TO_EMAIL; the Resend key ONLY from RESEND_API_KEY (both set in Render).
const FROM = process.env.EMAIL_FROM || 'onboarding@resend.dev'

const hits = new Map<string, number[]>()
function limited(ip: string) {
  const now = Date.now(), win = 60 * 60 * 1000
  const arr = (hits.get(ip) || []).filter(t => now - t < win)
  arr.push(now); hits.set(ip, arr)
  return arr.length > 5
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const b = await req.json().catch(() => ({}))
  // Honeypot: real visitors never fill the hidden "website" field. Pretend success to bots.
  if (b.website) return NextResponse.json({ ok: true })
  if (limited(ip)) return NextResponse.json({ error: 'Too many messages from this connection. Please try again later.' }, { status: 429 })

  const name = String(b.name || '').trim().slice(0, 120)
  const email = String(b.email || '').trim().slice(0, 200)
  const company = String(b.company || '').trim().slice(0, 160)
  const message = String(b.message || '').trim().slice(0, 4000)
  if (!name || !message) return NextResponse.json({ error: 'Please enter your name and a message.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })

  const svc = createServiceClient()
  const { data: row, error } = await svc.from('contact_enquiries').insert({ name, email, company: company || null, message, ip }).select('id').maybeSingle()
  if (error) console.error('contact save failed:', error.message)

  let emailed = false
  const to = process.env.CONTACT_TO_EMAIL
  if (to && process.env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM, to: [to], reply_to: email,
          subject: `ProcureIQ enquiry from ${name}${company ? ' (' + company + ')' : ''}`,
          html: `<div style="font-family:system-ui,sans-serif;max-width:560px"><h2 style="color:#3C2B5A;margin:0 0 12px">New enquiry from the ProcureIQ home page</h2>
            <p><b>Name:</b> ${esc(name)}<br><b>Email:</b> ${esc(email)}<br><b>Company:</b> ${esc(company || '-')}</p>
            <p style="white-space:pre-wrap;background:#f6f4fb;padding:12px 14px;border-radius:8px">${esc(message)}</p>
            <p style="color:#6b7280;font-size:12px">Reply to this email to respond to ${esc(name)} directly.</p></div>`,
        }),
      })
      emailed = res.ok
      if (!res.ok) console.error('contact email failed:', res.status, JSON.stringify(await res.json().catch(() => ({}))))
    } catch (e: any) { console.error('contact email error:', e?.message) }
  } else { console.error('contact email skipped: CONTACT_TO_EMAIL or RESEND_API_KEY is not set') }

  if (row?.id && emailed) await svc.from('contact_enquiries').update({ emailed: true }).eq('id', row.id)
  // Success as long as it was saved or emailed, so a visitor's message is never lost.
  if (!row?.id && !emailed) return NextResponse.json({ error: 'Sorry, we could not send your message. Please try again shortly.' }, { status: 502 })
  return NextResponse.json({ ok: true })
}
