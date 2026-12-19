import { keepXeroAlive } from '@/lib/xero'
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'

// Called every few hours by GitHub Actions with  Authorization: Bearer <CRON_SECRET>.
// A request that has waited longer than ESCALATION_HOURS (default 48) at its current approval level is
// "escalated": an ESCALATE entry is written to the audit log (shows in the notification bell) and a reminder
// email goes to the approvers at that level plus the company's Admins. Each level of each request is
// escalated once (tracked through the audit log, so no schema change is needed).

function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const got = Buffer.from(request.headers.get('authorization') || '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

async function sendEmail(to: string, subject: string, html: string): Promise<string | null> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'onboarding@resend.dev', to: [to], subject, html }),
    })
    if (res.ok) return null
    const r = await res.json().catch(() => ({}))
    return String(r?.message || r?.error || `HTTP ${res.status}`)
  } catch (e: any) {
    return e?.message || 'network error'
  }
}

async function run(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const svc = createServiceClient()
  const hours = Math.max(1, parseInt(process.env.ESCALATION_HOURS || '48', 10) || 48)
  const cutoff = new Date(Date.now() - hours * 3600 * 1000).toISOString()
  const appUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || ''

  // Open approval steps older than the cutoff
  const { data: open, error } = await svc
    .from('approval_requests')
    .select('id, document_id, level, created_at')
    .eq('document_type', 'purchase_order')
    .eq('status', 'submitted')
    .lt('created_at', cutoff)
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })

  // One entry per (PO, level)
  const steps = new Map<string, { document_id: string; level: string }>()
  for (const r of open || []) steps.set(`${r.document_id}|${r.level}`, { document_id: r.document_id, level: r.level })

  let escalated = 0, emailed = 0
  const emailErrors: string[] = []

  for (const { document_id, level } of steps.values()) {
    const { data: po } = await svc.from('purchase_orders')
      .select('id, po_number, title, amount, currency, company_id, status').eq('id', document_id).single()
    // Skip voided, recalled, rejected or finished requests
    if (!po || !String(po.status).startsWith('pending')) continue

    // Already escalated at this level?
    const { data: prior } = await svc.from('audit_log').select('id')
      .eq('action', 'ESCALATE').eq('entity_id', po.id).contains('new_values', { level }).limit(1)
    if (prior && prior.length) continue

    // Recipients: approvers at this level + Admins of the company
    const wanted = level === 'FINANCE' ? ['FINANCE', 'ADMIN'] : [level, 'ADMIN']
    const { data: members } = await svc.from('company_members')
      .select('user_id, roles').eq('company_id', po.company_id).eq('is_active', true)
    const ids = (members || []).filter((m: any) => Array.isArray(m.roles) && m.roles.some((r: string) => wanted.includes(r)))
      .map((m: any) => m.user_id)
    const { data: profiles } = ids.length
      ? await svc.from('user_profiles').select('id, email, full_name').in('id', ids)
      : { data: [] as any[] }

    await svc.from('audit_log').insert({
      company_id: po.company_id, user_id: null, user_name: 'System', user_email: 'system@procureiq',
      action: 'ESCALATE', entity_type: 'purchase_order', entity_id: po.id, entity_ref: po.po_number,
      old_values: { status: po.status },
      new_values: { title: po.title, level, waiting_hours: hours, note: `Awaiting ${level} approval for more than ${hours}h` },
      severity: 'warning',
    })
    escalated++

    const subject = `Reminder: ${po.po_number} awaiting ${level} approval for over ${hours}h`
    const html = `<p>Request <b>${po.po_number}</b> &ndash; ${po.title} (${po.currency} ${Number(po.amount).toLocaleString()}) has been waiting for <b>${level}</b> approval for more than ${hours} hours.</p>` +
      (appUrl ? `<p><a href="${appUrl}/approvals">Open ProcureIQ approvals</a></p>` : '')
    for (const p of profiles || []) {
      if (!p.email) continue
      const err = await sendEmail(p.email, subject, html)
      if (err) emailErrors.push(`${p.email}: ${err}`); else emailed++
    }
  }

  const xeroRefreshed = await keepXeroAlive(svc).catch(() => 0)
  return NextResponse.json({ ok: true, thresholdHours: hours, openOverdue: steps.size, escalated, emailed, emailErrors, xeroRefreshed })
}

export const GET = run
export const POST = run
