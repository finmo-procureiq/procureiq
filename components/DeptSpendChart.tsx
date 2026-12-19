'use client'
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

type Period = 'month' | 'quarter' | 'half' | 'year'
const COLORS = ['#2563eb','#16a34a','#f59e0b','#dc2626','#7c3aed','#ea580c','#0891b2','#be185d','#65a30d','#6b7280']
const PERIODS: { key: Period; label: string }[] = [
  { key: 'month', label: 'Monthly' }, { key: 'quarter', label: 'Quarterly' },
  { key: 'half', label: 'Half-yearly' }, { key: 'year', label: 'Yearly' },
]
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// Returns [start, endExclusive, label] for the period containing `anchor`, shifted by `offset` periods
function range(period: Period, offset: number): { start: Date; end: Date; label: string } {
  const now = new Date()
  const y = now.getFullYear(), m = now.getMonth()
  if (period === 'month') {
    const s = new Date(y, m + offset, 1), e = new Date(y, m + offset + 1, 1)
    return { start: s, end: e, label: `${MON[s.getMonth()]} ${s.getFullYear()}` }
  }
  if (period === 'quarter') {
    const q = Math.floor(m / 3) + offset
    const s = new Date(y, q * 3, 1), e = new Date(y, q * 3 + 3, 1)
    return { start: s, end: e, label: `Q${Math.floor(s.getMonth() / 3) + 1} ${s.getFullYear()}` }
  }
  if (period === 'half') {
    const h = Math.floor(m / 6) + offset
    const s = new Date(y, h * 6, 1), e = new Date(y, h * 6 + 6, 1)
    return { start: s, end: e, label: `H${Math.floor(s.getMonth() / 6) + 1} ${s.getFullYear()}` }
  }
  const s = new Date(y + offset, 0, 1), e = new Date(y + offset + 1, 0, 1)
  return { start: s, end: e, label: `${s.getFullYear()}` }
}

const fmt = (n: number) => n >= 10000000 ? (n/10000000).toFixed(2)+' Cr' : n >= 100000 ? (n/100000).toFixed(2)+' L' : n >= 1000 ? (n/1000).toFixed(1)+'K' : String(Math.round(n))

export default function DeptSpendChart({ companyIds, companiesMap }: { companyIds: string[]; companiesMap: Record<string, any> }) {
  const supabase = createClient()
  const [period, setPeriod] = useState<Period>('month')
  const [offset, setOffset] = useState(0)
  const [rows, setRows] = useState<any[]>([])
  const [prevRows, setPrevRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('')

  const cur = useMemo(() => range(period, offset), [period, offset])
  const prev = useMemo(() => range(period, offset - 1), [period, offset])
  const key = companyIds.join(',')

  useEffect(() => {
    if (companyIds.length === 0) { setRows([]); setPrevRows([]); setLoading(false); return }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      const q = (from: Date, to: Date) => supabase.from('purchase_orders')
        .select('amount, currency, department, cost_center, company_id, final_action_at, created_at')
        .in('company_id', companyIds).in('status', ['approved', 'paid'])
        .gte('final_action_at', from.toISOString()).lt('final_action_at', to.toISOString())
        .limit(5000)
      const [a, b] = await Promise.all([q(cur.start, cur.end), q(prev.start, prev.end)])
      if (cancelled) return
      setRows(a.data || []); setPrevRows(b.data || []); setLoading(false)
    })()
    return () => { cancelled = true }
  }, [key, period, offset])

  // Different entities may use different currencies: never add them together
  const currencies = useMemo(() => {
    const set = new Set<string>()
    ;[...rows, ...prevRows].forEach(r => set.add(r.currency || companiesMap[r.company_id]?.currency || 'SGD'))
    return Array.from(set).sort()
  }, [rows, prevRows, companiesMap])
  const activeCur = currencies.includes(currency) ? currency : (currencies[0] || '')
  const cc = (r: any) => r.currency || companiesMap[r.company_id]?.currency || 'SGD'

  const data = useMemo(() => {
    const map: Record<string, number> = {}
    rows.filter(r => cc(r) === activeCur).forEach(r => {
      const d = ((r.department || r.cost_center || 'Unassigned') + '').trim() || 'Unassigned'
      map[d] = (map[d] || 0) + Number(r.amount || 0)
    })
    return Object.entries(map).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
  }, [rows, activeCur])
  const total = data.reduce((s, d) => s + d.amount, 0)
  const prevTotal = prevRows.filter(r => cc(r) === activeCur).reduce((s, r) => s + Number(r.amount || 0), 0)
  const delta = prevTotal > 0 ? Math.round((total - prevTotal) / prevTotal * 100) : null

  function csv() {
    const lines = ['Department,Amount,Currency,Share %', ...data.map(d => `"${d.name}",${d.amount.toFixed(2)},${activeCur},${total ? (d.amount/total*100).toFixed(1) : 0}`)]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = `ProcureIQ_DeptSpend_${cur.label.replace(' ', '_')}.csv`; a.click()
  }

  const btn = (active: boolean): React.CSSProperties => ({ padding:'6px 12px', border:'1px solid #e5e7eb', borderRadius:'8px', fontSize:'12px', cursor:'pointer', background: active ? '#2563eb' : '#fff', color: active ? '#fff' : '#374151', fontWeight: 500 })
  const nav: React.CSSProperties = { padding:'4px 10px', border:'1px solid #e5e7eb', borderRadius:'8px', background:'#fff', cursor:'pointer', fontSize:'14px' }

  return (
    <div style={{ background:'#fff', border:'1px solid #e5e7eb', borderRadius:'12px', padding:'20px', marginBottom:'24px' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'10px', marginBottom:'14px' }}>
        <div>
          <h2 style={{ fontSize:'15px', fontWeight:600, margin:0 }}>Department-wise Spend</h2>
          <div style={{ fontSize:'12px', color:'#6b7280', marginTop:'2px' }}>Approved &amp; paid requests, by approval date</div>
        </div>
        <div style={{ display:'flex', gap:'6px', flexWrap:'wrap' }}>
          {PERIODS.map(p => <button key={p.key} style={btn(period === p.key)} onClick={() => { setPeriod(p.key); setOffset(0) }}>{p.label}</button>)}
        </div>
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:'10px', flexWrap:'wrap', marginBottom:'12px' }}>
        <button style={nav} onClick={() => setOffset(o => o - 1)} aria-label="Previous period">‹</button>
        <span style={{ fontSize:'14px', fontWeight:600, minWidth:'90px', textAlign:'center' }}>{cur.label}</span>
        <button style={{ ...nav, opacity: offset >= 0 ? 0.4 : 1 }} disabled={offset >= 0} onClick={() => setOffset(o => o + 1)} aria-label="Next period">›</button>
        {offset !== 0 && <button style={{ ...nav, fontSize:'12px' }} onClick={() => setOffset(0)}>Current</button>}
        {currencies.length > 1 && (
          <span style={{ display:'flex', gap:'6px', marginLeft:'8px' }}>
            {currencies.map(c => <button key={c} style={btn(c === activeCur)} onClick={() => setCurrency(c)}>{c}</button>)}
          </span>
        )}
        <span style={{ marginLeft:'auto', fontSize:'13px', color:'#374151' }}>
          Total <b>{activeCur} {total.toLocaleString()}</b>
          {delta !== null && <span style={{ marginLeft:'8px', color: delta > 0 ? '#dc2626' : '#16a34a', fontSize:'12px' }}>{delta > 0 ? '▲' : '▼'} {Math.abs(delta)}% vs {prev.label}</span>}
        </span>
        {data.length > 0 && <button style={{ ...nav, fontSize:'12px' }} onClick={csv}>⬇ CSV</button>}
      </div>
      {loading ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af' }}>Loading…</div>
        : data.length === 0 ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af', fontSize:'14px' }}>No approved spend in {cur.label}.</div>
        : (
          <div style={{ width:'100%', height: Math.max(160, data.length * 38 + 30) }}>
            <ResponsiveContainer>
              <BarChart data={data} layout="vertical" margin={{ left: 10, right: 70, top: 0, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: any) => [`${activeCur} ${Number(v).toLocaleString()}`, 'Spend']} cursor={{ fill:'#f3f4f6' }} />
                <Bar dataKey="amount" radius={[0,4,4,0]} label={{ position:'right', fontSize:11, formatter: (v: any) => fmt(Number(v)) }}>
                  {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
    </div>
  )
}
