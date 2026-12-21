import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const hits = new Map<string, number[]>()

// POST { question }: answers questions about the requests THIS user is allowed to see (database row-level security applies).
// Needs ANTHROPIC_API_KEY in the server environment. Without it the assistant reports it is not switched on.
export async function POST(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return NextResponse.json({ error: 'not_enabled' }, { status: 503 })
  const { question } = await req.json().catch(() => ({}))
  const q = String(question || '').trim().slice(0, 600)
  if (!q) return NextResponse.json({ error: 'Ask a question first' }, { status: 400 })

  const now = Date.now()
  const recent = (hits.get(user.id) || []).filter(t => now - t < 3600_000)
  if (recent.length >= 30) return NextResponse.json({ error: 'Hourly limit reached, try again later' }, { status: 429 })
  hits.set(user.id, [...recent, now])

  const { data: pos } = await supabase.from('purchase_orders')
    .select('po_number, title, amount, currency, department, status, current_level, invoice_ref, created_at, company_id, supplier:suppliers(name)')
    .order('created_at', { ascending: false }).limit(250)
  const { data: cos } = await supabase.from('companies').select('id, name')
  const cn: Record<string, string> = {}; (cos || []).forEach((c: any) => { cn[c.id] = c.name })
  const rows = (pos || []).map((p: any) => [p.po_number, cn[p.company_id] || '', p.supplier?.name || '', p.title, p.amount, p.currency, p.department, p.status, p.current_level || '', p.invoice_ref || '', String(p.created_at).slice(0, 10)].join(' | '))

  const system = `You are ProcureIQ's assistant for a finance team. Answer ONLY from the request list below (columns: request no | entity | supplier | title | amount | currency | department | status | current level | invoice ref | created). Statuses pending_l1/l2/l3 mean waiting for that approval level. Never mix currencies in totals; show each currency separately. If the list cannot answer the question, say so. Be brief and plain. Today is ${new Date().toISOString().slice(0, 10)}.\n\nREQUESTS (${rows.length}, newest first):\n${rows.join('\n')}`
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 700, system, messages: [{ role: 'user', content: q }] }),
    })
    const j: any = await r.json()
    if (!r.ok) return NextResponse.json({ error: 'The AI service returned an error (' + r.status + ')' }, { status: 502 })
    return NextResponse.json({ answer: (j.content || []).map((c: any) => c.text || '').join('').trim() })
  } catch { return NextResponse.json({ error: 'Could not reach the AI service' }, { status: 502 }) }
}
