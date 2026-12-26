'use client'
import { useState } from 'react'

const money = (n: number, c: string) => { try { return new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n) } catch { return `${c} ${n}` } }

export default function PricingSection({ plans }: { plans: any[] }) {
  const [cur, setCur] = useState<'USD' | 'INR'>('USD')
  const shown = plans.filter(p => Number(p.prices?.[cur]?.price_monthly) > 0)
  if (!shown.length) return null
  return (
    <section className="hp-sec" id="pricing">
      <div className="hp-wrap">
        <h2 className="hp-h2">Simple pricing</h2>
        <p className="hp-sub">Start with a 7-day free trial, no card needed. Pick the plan that fits. You can change it any time.</p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 26 }}>
          {(['USD', 'INR'] as const).map(c => <button key={c} onClick={() => setCur(c)} className={'hp-btn ' + (cur === c ? 'hp-btn-primary' : 'hp-btn-ghost')} style={{ padding: '8px 18px' }}>{c === 'USD' ? 'USD (outside India)' : 'INR (India)'}</button>)}
        </div>
        <div className="hp-grid" style={{ gridTemplateColumns: `repeat(${Math.min(shown.length, 3)}, 1fr)` }}>
          {shown.map((p, i) => { const pr = p.prices[cur]; return (
            <div className="hp-card" key={p.id} style={i === 1 && shown.length > 2 ? { borderColor: '#9B72F5', boxShadow: '0 14px 36px rgba(109,63,224,.15)' } : undefined}>
              <h3>{p.name}</h3>
              <div style={{ fontSize: 34, fontWeight: 800, color: '#241a3d', margin: '8px 0 2px' }}>{money(Number(pr.price_monthly), cur)}<span style={{ fontSize: 14, fontWeight: 500, color: '#6b6585' }}> / month</span></div>
              <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 18px', color: '#4b4560', fontSize: 14.5, lineHeight: 1.9 }}>
                <li>✓ {p.max_entities == null ? 'Unlimited entities' : p.max_entities + (p.max_entities === 1 ? ' entity' : ' entities')}</li>
                <li>✓ {p.max_users == null ? 'Unlimited users' : 'Up to ' + p.max_users + ' users'}</li>
                <li>✓ Approvals, suppliers, payables, audit trail</li>
                {Number(pr.extra_user_price) > 0 && <li>✓ Extra users {money(Number(pr.extra_user_price), cur)} / month each</li>}
              </ul>
              <a href={'/signup?plan=' + encodeURIComponent(p.name)} className="hp-btn hp-btn-primary" style={{ display: 'block', textAlign: 'center' }}>Start free trial</a>
            </div>) })}
        </div>
        <p style={{ textAlign: 'center', color: '#8a8499', fontSize: 13, marginTop: 16 }}>Billed monthly in advance by bank transfer. Customers in India are billed in INR; everyone else in USD.</p>
      </div>
    </section>
  )
}
