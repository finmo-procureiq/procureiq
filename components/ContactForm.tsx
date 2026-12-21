'use client'
import { useState } from 'react'

export default function ContactForm() {
  const [f, setF] = useState({ name: '', email: '', company: '', message: '', website: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [err, setErr] = useState('')
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setState('sending')
    const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) setState('done'); else { setErr(d.error || 'Something went wrong. Please try again.'); setState('idle') }
  }

  if (state === 'done') return (
    <div className="hp-done"><div style={{ fontSize: 40 }}>✅</div><h3>Thank you, we have your message.</h3><p>We will get back to you at {f.email} soon.</p></div>
  )
  return (
    <form onSubmit={submit} className="hp-form" noValidate>
      <div className="hp-row">
        <label>Your name<input value={f.name} onChange={set('name')} required maxLength={120} autoComplete="name" /></label>
        <label>Work email<input type="email" value={f.email} onChange={set('email')} required maxLength={200} autoComplete="email" /></label>
      </div>
      <label>Company <span style={{ opacity: .6 }}>(optional)</span><input value={f.company} onChange={set('company')} maxLength={160} autoComplete="organization" /></label>
      <label>How can we help?<textarea value={f.message} onChange={set('message')} required rows={5} maxLength={4000} placeholder="Tell us about your approval process and what you would like to improve." /></label>
      <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', height: 0, opacity: 0 }} />
      {err && <div className="hp-err" role="alert">{err}</div>}
      <button type="submit" disabled={state === 'sending'} className="hp-btn hp-btn-primary" style={{ width: '100%' }}>{state === 'sending' ? 'Sending…' : 'Send message'}</button>
    </form>
  )
}
