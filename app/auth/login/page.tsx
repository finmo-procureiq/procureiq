'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'

const FEATURES = [
  { icon: '🏢', title: 'One place for every entity', text: 'Each entity keeps its own approvers, departments and currency.' },
  { icon: '✅', title: 'Maker-checker approvals', text: 'Requests move through L1, L2 and L3 with reminders, escalation and a full audit trail.' },
  { icon: '📊', title: 'Live spend and payables', text: 'Spend by department, a group view and payables ageing on the dashboard.' },
  { icon: '🔗', title: 'Connected to accounting', text: 'Approved bills flow to the right ledger with the invoice attached.' },
]

export default function LoginPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const supabase = createClient()

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get('error')
    if (e) setError(e === 'auth_failed' ? 'We could not sign you in. Please try again with your company Google account.' : decodeURIComponent(e).replace(/\+/g, ' '))
  }, [])

  async function signInWithGoogle() {
    setLoading(true); setError('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) { setLoading(false); setError(error.message) }
  }

  return (
    <>
      <style>{`
        .main-content{margin-left:0 !important;min-height:0 !important}
        html,body{overflow:hidden}
        .lg-wrap{height:100vh;height:100dvh;overflow:hidden;display:flex;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:#f6f4fb}
        .lg-brand{flex:1.45;position:relative;overflow:hidden;color:#fff;padding:clamp(16px,4vh,48px) clamp(28px,4.5vw,64px);display:flex;flex-direction:column;justify-content:space-between;gap:12px;background:linear-gradient(145deg,#2d1f47 0%,#3C2B5A 45%,#5b3fa0 100%)}
        .lg-brand:before{content:'';position:absolute;width:520px;height:520px;border-radius:50%;right:-160px;top:-160px;background:radial-gradient(circle,rgba(155,114,245,.55),rgba(155,114,245,0) 70%)}
        .lg-brand:after{content:'';position:absolute;width:420px;height:420px;border-radius:50%;left:-140px;bottom:-140px;background:radial-gradient(circle,rgba(19,181,234,.28),rgba(19,181,234,0) 70%)}
        .lg-brand>*{position:relative;z-index:1}
        .lg-logo{font-size:clamp(26px,4.2vh,38px);font-weight:700;letter-spacing:-.5px}
        .lg-logo span{color:#b794ff}
        .lg-sub{font-size:clamp(10px,1.6vh,13px);letter-spacing:2px;text-transform:uppercase;opacity:.65;margin-top:2px}
        .lg-h{font-size:clamp(20px,2vw,36px);white-space:nowrap;line-height:1.2;font-weight:700;letter-spacing:-.6px;margin:0 0 clamp(6px,1.6vh,14px)}
        .lg-p{font-size:clamp(13px,2.2vh,19px);opacity:.82;max-width:620px;line-height:1.45;margin:0 0 clamp(14px,4.5vh,44px)}
        .lg-f{display:flex;gap:16px;margin-bottom:clamp(10px,2.8vh,26px);max-width:620px}
        .lg-fi{flex:0 0 clamp(36px,6vh,52px);height:clamp(36px,6vh,52px);border-radius:14px;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:clamp(16px,2.6vh,24px)}
        .lg-ft{font-weight:600;font-size:clamp(14px,2.4vh,19px);margin-bottom:2px}
        .lg-fx{font-size:clamp(12px,1.95vh,15.5px);opacity:.75;line-height:1.4}
        .lg-foot{font-size:clamp(11px,1.7vh,14px);opacity:.6}
        .lg-form{flex:.7;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}
        .lg-card{width:100%;max-width:360px}
        .lg-mlogo{display:none;text-align:center;margin-bottom:28px;font-size:28px;font-weight:700;color:#3C2B5A}
        .lg-mlogo span{color:#9B72F5}
        .lg-title{font-size:26px;font-weight:700;color:#1f1535;letter-spacing:-.5px;margin:0 0 6px}
        .lg-desc{font-size:14.5px;color:#6b7280;margin:0 0 28px;line-height:1.5}
        .lg-btn{width:100%;padding:14px;border:1.5px solid #e2dff0;border-radius:12px;background:#fff;font-size:15px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:12px;color:#2b2540;transition:all .15s;box-shadow:0 1px 2px rgba(60,43,90,.06)}
        .lg-btn:hover:not(:disabled){border-color:#9B72F5;box-shadow:0 6px 18px rgba(155,114,245,.22);transform:translateY(-1px)}
        .lg-btn:disabled{opacity:.7;cursor:default}
        .lg-err{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:16px;line-height:1.4}
        .lg-note{margin-top:22px;font-size:12.5px;color:#8a8499;line-height:1.55;display:flex;gap:8px}
        .lg-sep{display:flex;align-items:center;gap:10px;margin:26px 0 0;color:#b3aec2;font-size:11px;text-transform:uppercase;letter-spacing:1.2px}
        .lg-sep:before,.lg-sep:after{content:'';flex:1;height:1px;background:#e8e5f1}
        .lg-chips{display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap}
        .lg-chip{font-size:11.5px;color:#5b4a85;background:#efeafb;padding:4px 10px;border-radius:20px;font-weight:500}
        @media (max-width:900px){.lg-brand{display:none}.lg-mlogo{display:block}.lg-form{background:linear-gradient(160deg,#f6f4fb,#ece6fa)}}
      `}</style>
      <div className="lg-wrap">
        <div className="lg-brand">
          <div>
            <div className="lg-logo">Procure<span>IQ</span></div>
            <div className="lg-sub">Enterprise</div>
          </div>
          <div>
            <h1 className="lg-h">Procurement approvals, without the chasing.</h1>
            <p className="lg-p">Raise, approve and pay purchase requests, with every step recorded.</p>
            {FEATURES.map(f => (
              <div className="lg-f" key={f.title}>
                <div className="lg-fi">{f.icon}</div>
                <div><div className="lg-ft">{f.title}</div><div className="lg-fx">{f.text}</div></div>
              </div>
            ))}
          </div>
          <div className="lg-foot">Access is limited to authorised team members</div>
        </div>

        <div className="lg-form">
          <div className="lg-card">
            <div className="lg-mlogo">Procure<span>IQ</span></div>
            <h2 className="lg-title">Welcome back</h2>
            <p className="lg-desc">Sign in with your company Google account to continue.</p>
            {error && <div className="lg-err" role="alert">{error}</div>}
            <button className="lg-btn" onClick={signInWithGoogle} disabled={loading}>
              <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden="true">
                <path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 0 0 2.38-5.88c0-.57-.05-.66-.15-1.18z"/>
                <path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2a4.8 4.8 0 0 1-7.18-2.54H1.83v2.07A8 8 0 0 0 8.98 17z"/>
                <path fill="#FBBC05" d="M4.5 10.52a4.8 4.8 0 0 1 0-3.04V5.41H1.83a8 8 0 0 0 0 7.18l2.67-2.07z"/>
                <path fill="#EA4335" d="M8.98 4.18c1.17 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 0 0 1.83 5.4L4.5 7.49a4.77 4.77 0 0 1 4.48-3.3z"/>
              </svg>
              {loading ? 'Redirecting to Google…' : 'Continue with Google'}
            </button>
            <div className="lg-note"><span>🔒</span><span>Your access depends on the role set for you in each entity. If you cannot get in, ask your administrator to add your email.</span></div>
          </div>
        </div>
      </div>
    </>
  )
}
