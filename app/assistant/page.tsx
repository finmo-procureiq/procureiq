'use client'
import { useState } from 'react'

const EXAMPLES = ['What is waiting for L2 approval?', 'Which suppliers have the highest spend this month?', 'List approved requests not yet paid', 'Any invoice numbers that appear twice?']

export default function AssistantPage() {
  const [q, setQ] = useState('')
  const [log, setLog] = useState<{ q: string; a: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [off, setOff] = useState(false)

  async function ask(text: string) {
    const t = text.trim(); if (!t || busy) return
    setBusy(true); setQ('')
    const r = await fetch('/api/ai/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: t }) })
    const d = await r.json().catch(() => ({}))
    if (d.error === 'not_enabled') setOff(true)
    else setLog(l => [{ q: t, a: d.answer || d.error || 'No answer' }, ...l])
    setBusy(false)
  }

  return (
    <div style={{ padding: '28px', maxWidth: '820px' }}>
      <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>✨ Ask ProcureIQ</h1>
      <p style={{ color: '#6b7280', fontSize: '14px', margin: '4px 0 18px' }}>Ask in plain English about requests, approvals and suppliers. You only get answers from data you are allowed to see.</p>
      {off && <div style={{ background: '#fffbeb', color: '#92400e', padding: '12px 14px', borderRadius: '10px', fontSize: '13px', marginBottom: '14px' }}>The assistant is not switched on yet. An administrator needs to add the AI key in the server settings.</div>}
      <div style={{ display: 'flex', gap: '8px' }}>
        <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask(q)} placeholder="e.g. What is waiting for L2 approval?" maxLength={600}
          style={{ flex: 1, padding: '11px 14px', border: '1px solid #e5e7eb', borderRadius: '10px', fontSize: '14px' }} />
        <button onClick={() => ask(q)} disabled={busy || !q.trim()} style={{ padding: '0 20px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 600, cursor: 'pointer', opacity: busy || !q.trim() ? .6 : 1 }}>{busy ? 'Thinking…' : 'Ask'}</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '12px 0 20px' }}>
        {EXAMPLES.map(e => <button key={e} onClick={() => ask(e)} style={{ fontSize: '12px', padding: '6px 10px', border: '1px solid #e5e7eb', background: '#fff', borderRadius: '999px', cursor: 'pointer', color: '#4b5563' }}>{e}</button>)}
      </div>
      {log.map((m, i) => (
        <div key={i} style={{ marginBottom: '14px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#4c1d95' }}>{m.q}</div>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: '14px', background: '#f9fafb', border: '1px solid #f0f0f5', borderRadius: '10px', padding: '12px 14px', marginTop: '4px' }}>{m.a}</div>
        </div>))}
      <p style={{ fontSize: '11px', color: '#9ca3af' }}>AI can make mistakes. Check important figures against the requests themselves.</p>
    </div>
  )
}
