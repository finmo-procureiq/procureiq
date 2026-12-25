'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'

const card: any = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 20, marginBottom: 16 }
const btn = (primary = true): any => ({ padding: '9px 16px', borderRadius: 8, border: primary ? 'none' : '1px solid #d1d5db', background: primary ? '#7c3aed' : '#fff', color: primary ? '#fff' : '#374151', fontWeight: 600, fontSize: 13, cursor: 'pointer' })

export default function SecurityPage() {
  const supabase = createClient()
  const [factors, setFactors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [policy, setPolicy] = useState<{ required: boolean; canChange: boolean } | null>(null)

  async function load() {
    const { data } = await supabase.auth.mfa.listFactors()
    setFactors((data?.totp || []).filter((f: any) => f.status === 'verified'))
    const cid = localStorage.getItem('activeCompanyId') || ''
    const p = await fetch('/api/security?companyId=' + cid).then(r => r.json()).catch(() => null)
    if (p && !p.error) setPolicy(p)
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  async function start() {
    setMsg('')
    // remove any half-finished set-up first
    const { data } = await supabase.auth.mfa.listFactors()
    for (const f of (data?.all || []).filter((x: any) => x.status === 'unverified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data: e, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ProcureIQ ' + new Date().toISOString().slice(0, 10) })
    if (error || !e) { setMsg(error?.message || 'Could not start set-up'); return }
    setEnroll({ id: e.id, qr: e.totp.qr_code, secret: e.totp.secret })
  }
  async function confirmEnroll() {
    if (!enroll) return
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code })
    if (error) { setMsg('That code was not accepted. Try the latest code.'); setCode(''); return }
    setEnroll(null); setCode(''); setMsg('Two-step verification is on.'); load()
  }
  async function remove(id: string) {
    if (!confirm('Turn off two-step verification for your account?')) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
    setMsg(error ? error.message : 'Two-step verification is off.'); load()
  }
  async function setRequired(v: boolean) {
    const cid = localStorage.getItem('activeCompanyId') || ''
    const r = await fetch('/api/security', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyId: cid, required: v }) })
    setMsg(r.ok ? (v ? 'Everyone in your organisation must now set up two-step verification.' : 'Two-step verification is no longer required for everyone.') : 'Could not change the setting'); load()
  }

  if (loading) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  const on = factors.length > 0
  return (
    <div style={{ padding: 28, maxWidth: 640 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Security</h1>
      <p style={{ color: '#6b7280', fontSize: 14, margin: '4px 0 16px' }}>Protect your account with a second step at sign-in: a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy and similar).</p>
      {msg && <div style={{ background: '#f5f3ff', color: '#4c1d95', padding: '9px 12px', borderRadius: 8, fontSize: 13, marginBottom: 12 }}>{msg}</div>}

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <strong style={{ fontSize: 16 }}>Two-step verification</strong>
          <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: on ? '#dcfce7' : '#f3f4f6', color: on ? '#166534' : '#4b5563' }}>{on ? 'On' : 'Off'}</span>
        </div>
        {!on && !enroll && <button style={btn()} onClick={start}>Set up</button>}
        {enroll && (
          <div>
            <ol style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 18, margin: '0 0 10px' }}>
              <li>Open your authenticator app and add an account by scanning this code.</li>
              <li>Enter the 6-digit code it shows, then press Confirm.</li>
            </ol>
            <img src={enroll.qr} alt="QR code" width={180} height={180} style={{ border: '1px solid #e5e7eb', borderRadius: 8 }} />
            <div style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 10px' }}>Cannot scan? Enter this key manually: <code style={{ background: '#f3f4f6', padding: '2px 6px', borderRadius: 4 }}>{enroll.secret}</code></div>
            <input inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" style={{ padding: '10px 12px', fontSize: 18, letterSpacing: 4, width: 160, border: '1px solid #d1d5db', borderRadius: 8 }} />{' '}
            <button style={btn()} disabled={code.length !== 6} onClick={confirmEnroll}>Confirm</button>{' '}
            <button style={btn(false)} onClick={() => { supabase.auth.mfa.unenroll({ factorId: enroll.id }); setEnroll(null); setCode('') }}>Cancel</button>
          </div>)}
        {on && factors.map(f => (
          <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
            <span>Authenticator app <span style={{ color: '#9ca3af' }}>· added {String(f.created_at).slice(0, 10)}</span></span>
            <button style={btn(false)} onClick={() => remove(f.id)}>Turn off</button>
          </div>))}
      </div>

      {policy?.canChange && (
        <div style={card}>
          <strong style={{ fontSize: 16 }}>Organisation policy (Admin)</strong>
          <p style={{ fontSize: 13, color: '#6b7280', margin: '6px 0 10px' }}>Require every user in your organisation to set up two-step verification before they can use ProcureIQ. Turn this on after you have set up your own.</p>
          <label style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={policy.required} disabled={!on && !policy.required} onChange={e => setRequired(e.target.checked)} />
            Require two-step verification for everyone
          </label>
          {!on && !policy.required && <div style={{ fontSize: 12, color: '#854d0e', marginTop: 6 }}>Set up your own two-step verification first.</div>}
        </div>)}
      <p style={{ fontSize: 12, color: '#9ca3af' }}>If someone loses their phone, an Admin can reset their two-step verification from Users &amp; Roles.</p>
    </div>
  )
}
