'use client'
import React, { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/browser'
import { BUCKETS, ApItem, loadOpenAP } from '@/lib/ap'

const num = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n))
const card: React.CSSProperties = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', marginBottom: 20 }
const th: React.CSSProperties = { padding: '10px 14px', textAlign: 'right', fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.4px', borderBottom: '1px solid #e5e7eb', background: '#f9fafb', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '10px 14px', textAlign: 'right', fontSize: 13, borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' }
const bucketColor = ['#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#991b1b']

export default function APAgingPage() {
  const supabase = createClient()
  const [companies, setCompanies] = useState<any[]>([])
  const [scope, setScope] = useState<string>('ALL')            // 'ALL' = group, else company id
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10))
  const [items, setItems] = useState<ApItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reporting, setReporting] = useState('SGD')
  const [rates, setRates] = useState<Record<string, string>>({})   // currency -> rate to reporting
  const [canEditFx, setCanEditFx] = useState(false)
  const [savingFx, setSavingFx] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => { init() }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: rows } = await supabase
      .from('company_members')
      .select('company_id, companies:company_id(id, name, code, currency, is_active)')
      .eq('user_id', user.id).eq('is_active', true)
    const seen = new Set<string>()
    const cos = (rows || []).map((r: any) => r.companies).filter(Boolean)
      .filter((c: any) => c.is_active && !seen.has(c.id) && seen.add(c.id))
    setCompanies(cos)
    // Default reporting currency: SGD if any entity uses it, otherwise the first entity's currency
    const cur = cos.map((c: any) => c.currency)
    setReporting(cur.includes('SGD') ? 'SGD' : (cur[0] || 'SGD'))
    const rr = await fetch('/api/companies/my-role').then(r => r.json()).catch(() => ({}))
    setCanEditFx((rr?.roles || []).some((r: string) => ['ADMIN', 'FINANCE'].includes(r)))
  }

  useEffect(() => { if (companies.length) loadData() }, [companies, asOf])
  useEffect(() => { loadRates() }, [reporting])

  async function loadData() {
    setLoading(true)
    setItems(await loadOpenAP(supabase, companies.map(c => c.id), asOf))
    setLoading(false)
  }

  async function loadRates() {
    const { data } = await supabase.from('po_fx_rates').select('currency, rate').eq('reporting_currency', reporting)
    const m: Record<string, string> = {}
    ;(data || []).forEach((r: any) => { m[r.currency] = String(r.rate) })
    setRates(m)
  }

  async function saveRates() {
    setSavingFx(true)
    const rows = currenciesPresent.filter(c => c !== reporting && Number(rates[c]) > 0)
      .map(c => ({ currency: c, reporting_currency: reporting, rate: Number(rates[c]), updated_at: new Date().toISOString() }))
    if (rows.length) {
      const { error } = await supabase.from('po_fx_rates').upsert(rows, { onConflict: 'currency,reporting_currency' })
      if (error) alert('Could not save rates: ' + error.message)
    }
    setSavingFx(false)
  }

  const scoped = useMemo(() => scope === 'ALL' ? items : items.filter(i => i.company_id === scope), [items, scope])
  const currenciesPresent = useMemo(() => Array.from(new Set(items.map(i => i.currency))).sort(), [items])
  const rateFor = (cur: string): number | null => cur === reporting ? 1 : (Number(rates[cur]) > 0 ? Number(rates[cur]) : null)
  const conv = (i: ApItem): number | null => { const r = rateFor(i.currency); return r === null ? null : i.amount * r }
  const coName = (id: string) => companies.find(c => c.id === id)

  const unconverted = scoped.filter(i => conv(i) === null)
  const convertible = scoped.filter(i => conv(i) !== null)

  function aggregate(keyFn: (i: ApItem) => string) {
    const m = new Map<string, { b: number[]; total: number; native: Record<string, number>; items: ApItem[] }>()
    for (const i of convertible) {
      const k = keyFn(i)
      if (!m.has(k)) m.set(k, { b: [0, 0, 0, 0, 0], total: 0, native: {}, items: [] })
      const row = m.get(k)!, v = conv(i)!
      row.b[i.bucket] += v; row.total += v; row.items.push(i)
      row.native[i.currency] = (row.native[i.currency] || 0) + i.amount
    }
    return Array.from(m.entries()).sort((a, b) => b[1].total - a[1].total)
  }
  const byEntity = useMemo(() => aggregate(i => i.company_id), [convertible, rates, reporting])
  const bySupplier = useMemo(() => aggregate(i => i.supplier), [convertible, rates, reporting])
  const colTotals = [0, 1, 2, 3, 4].map(b => convertible.reduce((s, i) => s + (i.bucket === b ? conv(i)! : 0), 0))
  const grand = colTotals.reduce((a, b) => a + b, 0)
  const overdue = colTotals.slice(1).reduce((a, b) => a + b, 0)

  // Native-currency view (no conversion needed, always exact)
  const nativeRows = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const i of scoped) {
      if (!m.has(i.currency)) m.set(i.currency, [0, 0, 0, 0, 0])
      m.get(i.currency)![i.bucket] += i.amount
    }
    return Array.from(m.entries()).sort()
  }, [scoped])

  function exportCSV() {
    const esc = (v: any) => { const s = String(v ?? '').replace(/"/g, '""'); return /[,"\n]/.test(s) ? `"${s}"` : s }
    const head = ['Entity', 'Supplier', 'Invoice / PO', 'Source', 'Due date', 'Days past due', 'Bucket', 'Currency', 'Amount', `Rate to ${reporting}`, `Amount (${reporting})`]
    const rows = scoped.map(i => [coName(i.company_id)?.code || '', i.supplier, i.invoice, i.source, i.due_date, Math.max(i.days, 0), BUCKETS[i.bucket], i.currency, i.amount, rateFor(i.currency) ?? 'MISSING', conv(i) ?? ''])
    const csv = [head, ...rows].map(r => r.map(esc).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `AP_Aging_${scope === 'ALL' ? 'Group' : coName(scope)?.code}_${asOf}.csv`
    a.click()
  }

  const chip = (active: boolean): React.CSSProperties => ({ padding: '6px 14px', borderRadius: 20, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, background: active ? '#7c3aed' : 'transparent', color: active ? '#fff' : '#6b7280' })

  return (
    <div style={{ padding: '32px 36px', maxWidth: 1250 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>AP Aging</h1>
          <div style={{ color: '#6b7280', fontSize: 13, marginTop: 4 }}>Open supplier payables by days past due · {scope === 'ALL' ? `Group (${companies.length} entities)` : coName(scope)?.name}</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 12, color: '#6b7280', marginRight: 4 }}>Entity:</span>
            <button style={chip(scope === 'ALL')} onClick={() => setScope('ALL')}>Group</button>
            {companies.map(c => <button key={c.id} style={chip(scope === c.id)} onClick={() => setScope(c.id)}>{c.code}</button>)}
          </div>
          <label style={{ fontSize: 12, color: '#6b7280' }}>As of{' '}
            <input type="date" value={asOf} onChange={e => setAsOf(e.target.value)} style={{ padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 12 }} />
          </label>
          <label style={{ fontSize: 12, color: '#6b7280' }}>Report in{' '}
            <select value={reporting} onChange={e => setReporting(e.target.value)} style={{ padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 12 }}>
              {Array.from(new Set([reporting, 'SGD', 'INR', 'AUD', 'USD', ...currenciesPresent])).map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <button onClick={exportCSV} style={{ padding: '7px 14px', border: '1px solid #9B72F5', borderRadius: 8, background: '#fff', color: '#7c3aed', fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>⬇ CSV</button>
        </div>
      </div>

      {/* FX rates */}
      {currenciesPresent.some(c => c !== reporting) && (
        <div style={{ ...card, padding: '14px 18px', background: unconverted.length ? '#fffbeb' : '#fff' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Exchange rates to {reporting} <span style={{ fontWeight: 400, color: '#6b7280' }}>— used only to roll entities up into one total</span></div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            {currenciesPresent.filter(c => c !== reporting).map(c => (
              <label key={c} style={{ fontSize: 13 }}>1 {c} ={' '}
                <input value={rates[c] || ''} disabled={!canEditFx} placeholder="rate"
                  onChange={e => setRates({ ...rates, [c]: e.target.value })}
                  style={{ width: 90, padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }} /> {reporting}
              </label>
            ))}
            {canEditFx
              ? <button onClick={saveRates} disabled={savingFx} style={{ padding: '6px 14px', border: 'none', borderRadius: 8, background: '#9B72F5', color: '#fff', fontSize: 13, cursor: 'pointer' }}>{savingFx ? 'Saving…' : 'Save rates'}</button>
              : <span style={{ fontSize: 12, color: '#9ca3af' }}>Rates are set by Finance / Admin</span>}
          </div>
          {unconverted.length > 0 && <div style={{ marginTop: 8, fontSize: 12, color: '#b45309' }}>⚠ {unconverted.length} item(s) in {Array.from(new Set(unconverted.map(i => i.currency))).join(', ')} are left out of the {reporting} totals below until a rate is entered. They are still fully shown in the native-currency table.</div>}
        </div>
      )}

      {loading ? <div style={{ padding: 40, color: '#9ca3af' }}>Loading…</div> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 14, marginBottom: 20 }}>
            {[
              { l: `Total outstanding (${reporting})`, v: num(grand), c: '#3C2B5A' },
              { l: 'Overdue', v: num(overdue), c: '#dc2626' },
              { l: '% overdue', v: grand ? Math.round(overdue / grand * 100) + '%' : '—', c: '#ea580c' },
              { l: 'Open items', v: String(scoped.length), c: '#2563eb' },
            ].map(k => (
              <div key={k.l} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '14px 18px' }}>
                <div style={{ fontSize: 11, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{k.l}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: k.c, marginTop: 4 }}>{k.v}</div>
              </div>
            ))}
          </div>

          <Section title={`By entity (${reporting})`}>
            <Matrix firstCol="Entity" rows={byEntity.map(([id, r]) => ({ key: id, label: `${coName(id)?.code || ''} · ${coName(id)?.name || ''}`, sub: Object.entries(r.native).map(([c, v]) => `${c} ${num(v)}`).join(' + '), b: r.b, total: r.total }))} totals={colTotals} grand={grand} />
          </Section>

          <Section title={`By supplier (${reporting}) — click a row for its invoices`}>
            <Matrix firstCol="Supplier"
              rows={bySupplier.map(([name, r]) => ({ key: name, label: name, b: r.b, total: r.total, items: r.items }))}
              totals={colTotals} grand={grand} expanded={expanded}
              onToggle={k => setExpanded(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })}
              coCode={id => coName(id)?.code || ''} />
          </Section>

          <Section title="By currency (native, no conversion)">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={{ ...th, textAlign: 'left' }}>Currency</th>{BUCKETS.map(b => <th key={b} style={th}>{b}</th>)}<th style={th}>Total</th></tr></thead>
              <tbody>{nativeRows.map(([cur, b]) => (
                <tr key={cur}><td style={{ ...td, textAlign: 'left', fontWeight: 600 }}>{cur}</td>{b.map((v, i) => <td key={i} style={td}>{v ? num(v) : '—'}</td>)}<td style={{ ...td, fontWeight: 700 }}>{num(b.reduce((a, c) => a + c, 0))}</td></tr>
              ))}</tbody>
            </table>
          </Section>
          <div style={{ fontSize: 12, color: '#9ca3af' }}>Includes recorded invoices not yet paid, plus approved POs with no invoice recorded (due = required-by date, or approval + 30 days). Group = every entity you are a member of.</div>
        </>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (<div style={card}><div style={{ padding: '12px 18px', fontSize: 14, fontWeight: 600, borderBottom: '1px solid #e5e7eb' }}>{title}</div><div style={{ overflowX: 'auto' }}>{children}</div></div>)
}

function Matrix({ firstCol, rows, totals, grand, expanded, onToggle, coCode }: {
  firstCol: string; totals: number[]; grand: number
  rows: { key: string; label: string; sub?: string; b: number[]; total: number; items?: ApItem[] }[]
  expanded?: Set<string>; onToggle?: (k: string) => void; coCode?: (id: string) => string
}) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={{ ...th, textAlign: 'left' }}>{firstCol}</th>{BUCKETS.map((b, i) => <th key={b} style={{ ...th, color: i ? bucketColor[i] : '#6b7280' }}>{b}</th>)}<th style={th}>Total</th></tr></thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={7} style={{ ...td, textAlign: 'center', color: '#9ca3af' }}>No open payables</td></tr>}
        {rows.map(r => (
          <React.Fragment key={r.key}>
            <tr onClick={() => onToggle?.(r.key)} style={{ cursor: onToggle ? 'pointer' : 'default' }}>
              <td style={{ ...td, textAlign: 'left', fontWeight: 500 }}>
                {onToggle && <span style={{ color: '#9ca3af', marginRight: 6 }}>{expanded?.has(r.key) ? '▾' : '▸'}</span>}{r.label}
                {r.sub && <div style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400 }}>{r.sub}</div>}
              </td>
              {r.b.map((v, i) => <td key={i} style={{ ...td, color: v && i ? bucketColor[i] : undefined }}>{v ? num(v) : '—'}</td>)}
              <td style={{ ...td, fontWeight: 700 }}>{num(r.total)}</td>
            </tr>
            {expanded?.has(r.key) && r.items?.map(i => (
              <tr key={i.id} style={{ background: '#faf8ff' }}>
                <td style={{ ...td, textAlign: 'left', fontSize: 12, color: '#6b7280', paddingLeft: 34 }}>{i.invoice} · {coCode?.(i.company_id)} · due {i.due_date}{i.days > 0 ? ` (${i.days}d late)` : ''}</td>
                <td colSpan={5} style={{ ...td, textAlign: 'right', fontSize: 12, color: '#6b7280' }}>{i.status}</td>
                <td style={{ ...td, fontSize: 12 }}>{i.currency} {num(i.amount)}</td>
              </tr>
            ))}
          </React.Fragment>
        ))}
        {rows.length > 0 && (
          <tr style={{ background: '#f9fafb' }}>
            <td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>Total</td>
            {totals.map((v, i) => <td key={i} style={{ ...td, fontWeight: 700 }}>{v ? num(v) : '—'}</td>)}
            <td style={{ ...td, fontWeight: 700 }}>{num(grand)}</td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
