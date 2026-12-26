'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import Logo from '@/components/Logo'

export default function Signup() {
  const supabase = createClient()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go() {
    setBusy(true); setErr('')
    const plan = new URLSearchParams(window.location.search).get('plan')
    const next = '/onboarding' + (plan ? '?plan=' + encodeURIComponent(plan) : '')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } })
    if (error) { setBusy(false); setErr(error.message) }
  }
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(160deg,#f6f4fb,#ece6fa)', padding: 20, fontFamily: 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif' }}>
      <style>{`.main-content{margin-left:0 !important}`}</style>
      <div style={{ background: '#fff', borderRadius: 16, padding: 32, width: 420, maxWidth: '100%', boxShadow: '0 10px 40px rgba(76,29,149,.12)' }}>
        <Logo size={38} />
        <h1 style={{ fontSize: 24, margin: '22px 0 6px', color: '#1f1535' }}>Start your free trial</h1>
        <p style={{ color: '#6b7280', fontSize: 14.5, lineHeight: 1.5, margin: '0 0 8px' }}>7 days free, no card needed. Sign in with your <strong>company</strong> Google account, set up your organisation and choose a plan. It takes about two minutes.</p>
        <ul style={{ color: '#4b4560', fontSize: 13.5, lineHeight: 1.8, paddingLeft: 18, margin: '0 0 18px' }}>
          <li>Personal addresses such as Gmail or Outlook are not accepted</li>
          <li>You become the Admin of your organisation</li>
          <li>Two-step verification is set up on first sign-in</li>
        </ul>
        {err && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '9px 12px', borderRadius: 10, fontSize: 13, marginBottom: 12 }}>{err}</div>}
        <button onClick={go} disabled={busy} style={{ width: '100%', padding: 13, background: '#6d3fe0', color: '#fff', border: 'none', borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: 'pointer', opacity: busy ? .7 : 1 }}>{busy ? 'Redirecting to Google…' : 'Continue with Google'}</button>
        <div style={{ fontSize: 12.5, color: '#8a8499', marginTop: 14 }}>Already have an account? <a href="/auth/login" style={{ color: '#6d3fe0', fontWeight: 600 }}>Sign in</a></div>
      </div>
    </div>
  )
}
