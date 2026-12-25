'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import Logo from '@/components/Logo'

export default function MfaChallenge() {
  const supabase = createClient()
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [factorId, setFactorId] = useState('')

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      const f = (data?.totp || []).find((x: any) => x.status === 'verified')
      if (f) setFactorId(f.id); else window.location.href = '/dashboard'
    })
  }, [])

  async function verify() {
    if (code.length !== 6 || !factorId || busy) return
    setBusy(true); setErr('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
    if (error) { setErr('That code was not accepted. Check the code in your authenticator app and try again.'); setBusy(false); setCode(''); return }
    const next = new URLSearchParams(window.location.search).get('next') || '/dashboard'
    window.location.href = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f3ff', padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 32, width: 380, maxWidth: '100%', boxShadow: '0 10px 40px rgba(76,29,149,.12)' }}>
        <Logo size={36} />
        <h1 style={{ fontSize: 20, margin: '22px 0 4px' }}>Two-step verification</h1>
        <p style={{ color: '#6b7280', fontSize: 14, margin: '0 0 16px' }}>Enter the 6-digit code from your authenticator app.</p>
        <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={e => e.key === 'Enter' && verify()}
          style={{ width: '100%', boxSizing: 'border-box', fontSize: 26, letterSpacing: 8, textAlign: 'center', padding: '12px', border: '1px solid #d1d5db', borderRadius: 10 }} placeholder="000000" />
        {err && <div style={{ color: '#991b1b', fontSize: 13, marginTop: 10 }}>{err}</div>}
        <button onClick={verify} disabled={code.length !== 6 || busy} style={{ width: '100%', marginTop: 14, padding: 12, background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 600, fontSize: 15, cursor: 'pointer', opacity: code.length !== 6 || busy ? .6 : 1 }}>{busy ? 'Checking…' : 'Verify'}</button>
        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 14, lineHeight: 1.5 }}>Lost your phone? Ask your organisation&apos;s Admin to reset your two-step verification.</div>
        <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/auth/login' }} style={{ marginTop: 10, background: 'none', border: 'none', color: '#7c3aed', cursor: 'pointer', fontSize: 13, padding: 0 }}>Sign out</button>
      </div>
    </div>
  )
}
