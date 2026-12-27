'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import Logo from '@/components/Logo'
import { COUNTRIES, billingCurrencyFor, isCompanyEmail, ENTITY_CURRENCIES, TRIAL_DAYS } from '@/lib/signup'
import { COMPANY } from '@/lib/brand'

const money = (n: number, c: string) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n) } catch { return `${c} ${n}` } }
const inp: any = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '1.5px solid #e2dcf1', borderRadius: 10, fontSize: 15, marginTop: 6, background: '#fcfbff' }

export default function Onboarding() {
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [plans, setPlans] = useState<any[]>([])
  const [f, setF] = useState<any>({ orgName: '', entityName: '', entityCode: '', country: 'India', entityCurrency: 'INR', planId: '', acceptTerms: false, acceptPrivacy: false })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { window.location.href = '/signup'; return }
      setEmail(data.user.email || '')
      const { data: m } = await supabase.from('company_members').select('company_id').eq('user_id', data.user.id).eq('is_active', true).limit(1)
      if (m?.length) window.location.href = '/dashboard'
    })
    fetch('/api/public/plans').then(r => r.json()).then(j => {
      setPlans(j.plans || [])
      const want = new URLSearchParams(window.location.search).get('plan')
      const p = (j.plans || []).find((x: any) => x.name === want) || (j.plans || [])[1] || (j.plans || [])[0]
      if (p) setF((x: any) => ({ ...x, planId: p.id }))
    }).catch(() => {})
  }, [])

  const cur = billingCurrencyFor(f.country)
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }))
  const bad = email && !isCompanyEmail(email)
  async function submit() {
    setBusy(true); setErr('')
    const r = await fetch('/api/onboarding', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErr(j.error || 'Something went wrong'); setBusy(false); return }
    if (j.companyId) localStorage.setItem('activeCompanyId', j.companyId)
    window.location.href = '/dashboard'
  }

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(160deg,#f6f4fb,#ece6fa)', padding: '28px 16px', fontFamily: 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif' }}>
      <style>{`.main-content{margin-left:0 !important}`}</style>
      <div style={{ maxWidth: 760, margin: '0 auto', background: '#fff', borderRadius: 16, padding: 30, boxShadow: '0 10px 40px rgba(76,29,149,.12)' }}>
        <Logo size={36} />
        <h1 style={{ fontSize: 24, margin: '18px 0 4px', color: '#1f1535' }}>Set up your organisation</h1>
        <p style={{ color: '#6b7280', fontSize: 14, margin: '0 0 18px' }}>Signed in as <strong>{email}</strong>. Your {TRIAL_DAYS}-day free trial starts now.</p>
        {bad && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: 10, fontSize: 13.5, marginBottom: 14 }}>This is a personal email address. Please sign out and sign up with your company Google account. <button onClick={async () => { await supabase.auth.signOut(); window.location.href = '/signup' }} style={{ background: 'none', border: 'none', color: '#b91c1c', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>Sign out</button></div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Organisation name<input style={inp} value={f.orgName} onChange={e => { set('orgName', e.target.value); if (!f.entityName) set('entityName', '') }} placeholder="Acme Holdings" /></label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Country<select style={inp} value={f.country} onChange={e => { const c = COUNTRIES.find(x => x.name === e.target.value); set('country', e.target.value); if (c) set('entityCurrency', c.currency) }}>{COUNTRIES.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>First entity (company) name<input style={inp} value={f.entityName} onChange={e => set('entityName', e.target.value)} placeholder={f.orgName || 'Same as organisation'} /></label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Entity code<input style={inp} maxLength={6} value={f.entityCode} onChange={e => set('entityCode', e.target.value.toUpperCase())} placeholder="e.g. ACME" /></label>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Entity currency<select style={inp} value={f.entityCurrency} onChange={e => set('entityCurrency', e.target.value)}>{ENTITY_CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
        </div>
        <div style={{ fontWeight: 700, margin: '22px 0 8px', fontSize: 15 }}>Choose your plan <span style={{ fontWeight: 400, color: '#6b7280', fontSize: 13 }}>(billed in {cur}, after your free trial)</span></div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {plans.map(p => { const pr = p.prices?.[cur]; if (!pr?.price_monthly) return null; const on = f.planId === p.id; return (
            <div key={p.id} onClick={() => set('planId', p.id)} style={{ flex: '1 1 190px', cursor: 'pointer', border: on ? '2px solid #6d3fe0' : '1.5px solid #e5e7eb', background: on ? '#f5f3ff' : '#fff', borderRadius: 12, padding: 14 }}>
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              <div style={{ fontSize: 22, fontWeight: 800, margin: '4px 0' }}>{money(Number(pr.price_monthly), cur)}<span style={{ fontSize: 12, fontWeight: 400, color: '#6b7280' }}> / month</span></div>
              <div style={{ fontSize: 12.5, color: '#6b7280' }}>{p.max_entities == null ? 'Unlimited' : p.max_entities} {p.max_entities === 1 ? 'entity' : 'entities'} · {p.max_users == null ? 'unlimited' : p.max_users} users</div>
            </div>) })}
        </div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, margin: '20px 0 6px', lineHeight: 1.5 }}>
          <input type="checkbox" checked={f.acceptTerms} onChange={e => set('acceptTerms', e.target.checked)} style={{ marginTop: 3 }} />
          <span>I accept the <a href="/terms" target="_blank" style={{ color: '#6d3fe0' }}>Terms of Service</a> and <a href="/privacy" target="_blank" style={{ color: '#6d3fe0' }}>Privacy Policy</a>, and the pricing above. My first invoice is raised when the free trial ends, is payable by bank transfer within 7 days, and the account is paused if it is not paid by the due date.</span>
        </label>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13.5, margin: '10px 0 6px', lineHeight: 1.5 }}>
          <input type="checkbox" checked={f.acceptPrivacy} onChange={e => set('acceptPrivacy', e.target.checked)} style={{ marginTop: 3 }} />
          <span>I consent to {COMPANY} processing my name, work email and the business information my organisation enters, to provide, secure and bill for the service, as described in the <a href="/privacy" target="_blank" style={{ color: '#6d3fe0' }}>Privacy Policy</a>. I can withdraw this consent at any time.</span>
        </label>
        {err && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '9px 12px', borderRadius: 10, fontSize: 13, margin: '10px 0' }}>{err}</div>}
        <button onClick={submit} disabled={busy || bad || !f.orgName || !f.entityCode || !f.planId || !f.acceptTerms || !f.acceptPrivacy} style={{ marginTop: 10, padding: '13px 22px', background: '#6d3fe0', color: '#fff', border: 'none', borderRadius: 12, fontWeight: 700, fontSize: 15, cursor: 'pointer', opacity: busy || bad || !f.orgName || !f.entityCode || !f.planId || !f.acceptTerms || !f.acceptPrivacy ? .55 : 1 }}>{busy ? 'Creating…' : 'Start free trial'}</button>
      </div>
    </div>
  )
}
