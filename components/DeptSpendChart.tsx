'use client'
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts'

type Period = 'month' | 'quarter' | 'half' | 'year'
type View = 'dept' | 'entity' | 'trend' | 'supplier'
const COLORS = ['#2563eb','#16a34a','#f59e0b','#dc2626','#7c3aed','#ea580c','#0891b2','#be185d','#65a30d','#6b7280']
const PERIODS: { key: Period; label: string }[] = [
  { key: 'month', label: 'Monthly' }, { key: 'quarter', label: 'Quarterly' },
  { key: 'half', label: 'Half-yearly' }, { key: 'year', label: 'Yearly' },
]
const VIEWS: { key: View; label: string }[] = [
  { key: 'dept', label: 'By department' }, { key: 'entity', label: 'By entity' },
  { key: 'trend', label: 'Trend' }, { key: 'supplier', label: 'Top suppliers' },
]
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const GROUP = 'GROUP'
const REPORT_CCY = 'SGD'
// Indicative rates into SGD for group consolidation. Editable in the UI, saved in this browser only.
const DEFAULT_FX: Record<string, number> = { SGD: 1, INR: 0.0155, AUD: 0.87, USD: 1.3 }

function range(period: Period, offset: number): { start: Date; end: Date; label: string } {
  const now = new Date(); const y = now.getFullYear(), m = now.getMonth()
  if (period === 'month') { const s = new Date(y, m + offset, 1); return { start: s, end: new Date(y, m + offset + 1, 1), label: `${MON[s.getMonth()]} ${String(s.getFullYear()).slice(2)}` } }
  if (period === 'quarter') { const q = Math.floor(m / 3) + offset; const s = new Date(y, q * 3, 1); return { start: s, end: new Date(y, q * 3 + 3, 1), label: `Q${Math.floor(s.getMonth() / 3) + 1} ${String(s.getFullYear()).slice(2)}` } }
  if (period === 'half') { const h = Math.floor(m / 6) + offset; const s = new Date(y, h * 6, 1); return { start: s, end: new Date(y, h * 6 + 6, 1), label: `H${Math.floor(s.getMonth() / 6) + 1} ${String(s.getFullYear()).slice(2)}` } }
  const s = new Date(y + offset, 0, 1); return { start: s, end: new Date(y + offset + 1, 0, 1), label: `${s.getFullYear()}` }
}
const fmt = (n: number) => n >= 10000000 ? (n/10000000).toFixed(2)+' Cr' : n >= 100000 ? (n/100000).toFixed(2)+' L' : n >= 1000 ? (n/1000).toFixed(1)+'K' : String(Math.round(n))

export default function DeptSpendChart({ companyIds, companiesMap }: { companyIds: string[]; companiesMap: Record<string, any> }) {
  const supabase = createClient()
  const [period, setPeriod] = useState<Period>('month')
  const [view, setView] = useState<View>('dept')
  const [offset, setOffset] = useState(0)
  const [rows, setRows] = useState<any[]>([])   // current + previous 5 periods
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('')
  const [fx, setFx] = useState<Record<string, number>>(DEFAULT_FX)
  const [showFx, setShowFx] = useState(false)
  const [demo, setDemo] = useState(false)

  useEffect(() => {
    supabase.from('po_fx_rates').select('currency, rate').eq('reporting_currency', REPORT_CCY).then(({ data }: any) => {
      if (data?.length) setFx(f => ({ ...f, ...Object.fromEntries(data.map((r: any) => [r.currency, Number(r.rate)])) }))
    })
  }, [])
  useEffect(() => { try { const s = localStorage.getItem('procureiq_fx'); if (s) setFx({ ...DEFAULT_FX, ...JSON.parse(s) }) } catch {} }, [])
  function saveFx(next: Record<string, number>) { setFx(next); try { localStorage.setItem('procureiq_fx', JSON.stringify(next)) } catch {} }

  const cur = useMemo(() => range(period, offset), [period, offset])
  const prev = useMemo(() => range(period, offset - 1), [period, offset])
  const key = companyIds.join(',')

  useEffect(() => {
    if (companyIds.length === 0) { setRows([]); setLoading(false); return }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      const from = range(period, offset - 5).start
      const { data } = await supabase.from('purchase_orders')
        .select('amount, currency, department, cost_center, company_id, final_action_at, supplier:suppliers(name)')
        .in('company_id', companyIds).eq('status', 'approved')
        .gte('final_action_at', from.toISOString()).lt('final_action_at', cur.end.toISOString()).limit(10000)
      if (cancelled) return
      setRows(data || []); setLoading(false)
    })()
    return () => { cancelled = true }
  }, [key, period, offset])

  const sample = useMemo(() => {
    if (!demo) return null
    const depts = ['Engineering','Marketing','Finance','Admin','HR','Operations','Legal']
    const sups = ['Acme Cloud Pte Ltd','Globex Services','Initech Consulting','Hooli Media','Umbrella Legal','Stark Logistics','Wayne Facilities','Vandelay Imports']
    const ids = companyIds.length ? companyIds : Object.keys(companiesMap)
    const out: any[] = []; let seed = 7
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
    for (let i = 0; i < 260; i++) {
      const cid = ids[Math.floor(rnd() * ids.length)]
      const co = companiesMap[cid] || {}
      const mult = co.currency === 'INR' ? 60 : co.currency === 'AUD' ? 1.1 : 1
      const d = new Date(); d.setDate(d.getDate() - Math.floor(rnd() * 900))
      out.push({ amount: Math.round((300 + rnd() * rnd() * 14000) * mult), currency: co.currency || 'SGD', department: depts[Math.floor(rnd() * rnd() * depts.length)], company_id: cid, final_action_at: d.toISOString(), supplier: { name: sups[Math.floor(rnd() * sups.length)] } })
    }
    return out
  }, [demo, key])
  const ccy = (r: any) => r.currency || companiesMap[r.company_id]?.currency || REPORT_CCY
  const allRows = sample || rows
  const currencies = useMemo(() => Array.from(new Set(allRows.map(ccy))).sort(), [allRows, companiesMap])
  const multi = currencies.length > 1 || companyIds.length > 1
  const mode = currency === GROUP && multi ? GROUP : (currencies.includes(currency) ? currency : (currencies.length > 1 ? GROUP : currencies[0] || REPORT_CCY))
  const shownCcy = mode === GROUP ? REPORT_CCY : mode
  const val = (r: any) => { const a = Number(r.amount || 0); return mode === GROUP ? a * (fx[ccy(r)] ?? 1) : a }
  const inMode = (r: any) => mode === GROUP || ccy(r) === mode
  const t = (r: any) => new Date(r.final_action_at).getTime()
  const curRows = allRows.filter(r => inMode(r) && t(r) >= cur.start.getTime() && t(r) < cur.end.getTime())
  const prevRows = allRows.filter(r => inMode(r) && t(r) >= prev.start.getTime() && t(r) < prev.end.getTime())
  const deptOf = (r: any) => ((r.department || r.cost_center || 'Unassigned') + '').trim() || 'Unassigned'

  const agg = (keyFn: (r: any) => string) => {
    const m: Record<string, number> = {}
    curRows.forEach(r => { const k = keyFn(r); m[k] = (m[k] || 0) + val(r) })
    return Object.entries(m).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
  }
  const byDept = useMemo(() => agg(deptOf), [allRows, mode, period, offset, fx])
  const byEntity = useMemo(() => agg(r => companiesMap[r.company_id]?.code || companiesMap[r.company_id]?.name || 'Entity'), [allRows, mode, period, offset, fx])
  const bySupplier = useMemo(() => agg(r => (r.supplier as any)?.name || 'Unknown').slice(0, 10), [allRows, mode, period, offset, fx])
  const total = byDept.reduce((s, d) => s + d.amount, 0)
  const prevTotal = prevRows.reduce((s, r) => s + val(r), 0)
  const delta = prevTotal > 0 ? Math.round((total - prevTotal) / prevTotal * 100) : null
  const topShare = bySupplier[0] && total ? Math.round(bySupplier[0].amount / total * 100) : 0

  // Trend: last 6 periods, stacked by top-5 departments (+ Other)
  const { trend, trendKeys } = useMemo(() => {
    const topDepts = byDept.slice(0, 5).map(d => d.name)
    const allDeptTotals: Record<string, number> = {}
    allRows.filter(inMode).forEach(r => { const d = deptOf(r); allDeptTotals[d] = (allDeptTotals[d] || 0) + val(r) })
    const keys = Object.entries(allDeptTotals).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0])
    const out: any[] = []
    for (let i = 5; i >= 0; i--) {
      const p = range(period, offset - i)
      const row: any = { name: p.label, Other: 0 }
      keys.forEach(k => row[k] = 0)
      allRows.filter(r => inMode(r) && t(r) >= p.start.getTime() && t(r) < p.end.getTime()).forEach(r => {
        const d = deptOf(r); const k = keys.includes(d) ? d : 'Other'; row[k] += val(r)
      })
      out.push(row)
    }
    return { trend: out, trendKeys: [...keys, 'Other'] }
  }, [allRows, mode, period, offset, fx])

  const shown = view === 'dept' ? byDept : view === 'entity' ? byEntity : bySupplier
  const scopeLabel = companyIds.length > 1 ? 'Group' : (companiesMap[companyIds[0]]?.code || 'Entity')

  function csv() {
    const lines = ['Name,Amount,Currency,Share %', ...shown.map(d => `"${d.name}",${d.amount.toFixed(2)},${shownCcy},${total ? (d.amount/total*100).toFixed(1) : 0}`)]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = `ProcureIQ_Spend_${view}_${cur.label.replace(' ', '_')}.csv`; a.click()
  }

  async function ppt() {
    const PptxGenJS = (await import('pptxgenjs')).default
    const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'
    const title = `${scopeLabel} Procurement Spend · ${cur.label}`
    const note = mode === GROUP ? `Consolidated in ${REPORT_CCY} at indicative rates: ${Object.entries(fx).filter(([k]) => currencies.includes(k) && k !== REPORT_CCY).map(([k, v]) => `1 ${k} = ${v} ${REPORT_CCY}`).join(', ')}` : `Currency: ${shownCcy}`
    const s1 = p.addSlide()
    s1.addText(title, { x: 0.5, y: 0.3, w: 12, h: 0.6, fontSize: 26, bold: true, color: '1c1917' })
    s1.addText(`Approved requests by approval date · generated ${new Date().toLocaleDateString('en-GB')}`, { x: 0.5, y: 0.9, w: 12, h: 0.35, fontSize: 12, color: '6b7280' })
    s1.addText(`${shownCcy} ${Math.round(total).toLocaleString()}`, { x: 0.5, y: 1.4, w: 5, h: 0.7, fontSize: 32, bold: true, color: '2563eb' })
    s1.addText(delta === null ? 'No previous-period data' : `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs ${prev.label}`, { x: 0.5, y: 2.1, w: 5, h: 0.4, fontSize: 14, color: delta !== null && delta > 0 ? 'dc2626' : '16a34a' })
    const top = byDept.slice(0, 10)
    if (top.length) s1.addChart('bar' as any, [{ name: 'Spend', labels: top.map(d => d.name), values: top.map(d => Math.round(d.amount)) }],
      { x: 0.5, y: 2.6, w: 12.2, h: 4.2, barDir: 'bar', chartColors: COLORS, showValue: true, dataLabelFormatCode: '#,##0', catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: 'none' }, showLegend: false, showTitle: true, title: 'Spend by department' })
    else s1.addText('No approved spend in this period.', { x: 0.5, y: 3, w: 12, h: 0.5, fontSize: 16, color: '9ca3af' })
    s1.addText(note, { x: 0.5, y: 7, w: 12.2, h: 0.3, fontSize: 9, color: '9ca3af' })

    const s2 = p.addSlide()
    s2.addText('Breakdown', { x: 0.5, y: 0.3, w: 12, h: 0.5, fontSize: 22, bold: true })
    const head = (t: string) => ({ text: t, options: { bold: true, color: 'ffffff', fill: { color: '1c1917' } } })
    const tbl = (name: string, data: { name: string; amount: number }[], x: number) => {
      s2.addText(name, { x, y: 0.95, w: 6, h: 0.3, fontSize: 13, bold: true, color: '374151' })
      s2.addTable([[head(name.replace('By ', '')), head(`Amount (${shownCcy})`), head('%')],
        ...data.slice(0, 10).map((d): any[] => [d.name, Math.round(d.amount).toLocaleString(), `${total ? Math.round(d.amount / total * 100) : 0}%`])],
        { x, y: 1.3, w: 6, fontSize: 11, border: { type: 'solid', color: 'e5e7eb', pt: 0.5 }, colW: [3, 2, 1] })
    }
    tbl('By department', byDept, 0.5)
    tbl(companyIds.length > 1 ? 'By entity' : 'Top suppliers', companyIds.length > 1 ? byEntity : bySupplier, 6.9)
    s2.addText(note, { x: 0.5, y: 7, w: 12.2, h: 0.3, fontSize: 9, color: '9ca3af' })
    await p.writeFile({ fileName: `ProcureIQ_${scopeLabel}_Spend_${cur.label.replace(' ', '_')}.pptx` })
  }

  const btn = (active: boolean): React.CSSProperties => ({ padding:'6px 12px', border:'1px solid #e5e7eb', borderRadius:'8px', fontSize:'12px', cursor:'pointer', background: active ? '#2563eb' : '#fff', color: active ? '#fff' : '#374151', fontWeight: 500 })
  const nav: React.CSSProperties = { padding:'4px 10px', border:'1px solid #e5e7eb', borderRadius:'8px', background:'#fff', cursor:'pointer', fontSize:'13px' }
  const barData = view === 'dept' || view === 'entity' || view === 'supplier' ? shown : []

  return (
    <div style={{ background:'#fff', border:'1px solid #e5e7eb', borderRadius:'12px', padding:'20px', marginBottom:'24px' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'10px', marginBottom:'12px' }}>
        <div>
          <h2 style={{ fontSize:'15px', fontWeight:600, margin:0 }}>Spend Analysis · {scopeLabel}</h2>
          <div style={{ fontSize:'12px', color:'#6b7280', marginTop:'2px' }}>Approved requests (including those already paid), by approval date</div>
        </div>
        <div style={{ display:'flex', gap:'6px', flexWrap:'wrap' }}>
          {PERIODS.map(p => <button key={p.key} style={btn(period === p.key)} onClick={() => { setPeriod(p.key); setOffset(0) }}>{p.label}</button>)}
        </div>
      </div>
      <div style={{ display:'flex', gap:'6px', flexWrap:'wrap', marginBottom:'12px' }}>
        {VIEWS.filter(v => v.key !== 'entity' || companyIds.length > 1).map(v => <button key={v.key} style={{ ...btn(view === v.key), background: view === v.key ? '#7c3aed' : '#fff' }} onClick={() => setView(v.key)}>{v.label}</button>)}
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:'10px', flexWrap:'wrap', marginBottom:'12px' }}>
        <button style={nav} onClick={() => setOffset(o => o - 1)} aria-label="Previous period">‹</button>
        <span style={{ fontSize:'14px', fontWeight:600, minWidth:'70px', textAlign:'center' }}>{cur.label}</span>
        <button style={{ ...nav, opacity: offset >= 0 ? 0.4 : 1 }} disabled={offset >= 0} onClick={() => setOffset(o => o + 1)} aria-label="Next period">›</button>
        {offset !== 0 && <button style={{ ...nav, fontSize:'12px' }} onClick={() => setOffset(0)}>Current</button>}
        {multi && (
          <span style={{ display:'flex', gap:'6px', marginLeft:'8px', flexWrap:'wrap' }}>
            <button style={btn(mode === GROUP)} onClick={() => setCurrency(GROUP)}>Group ({REPORT_CCY})</button>
            {currencies.map(c => <button key={c} style={btn(c === mode)} onClick={() => setCurrency(c)}>{c} only</button>)}
            {mode === GROUP && <button style={{ ...nav, fontSize:'12px' }} onClick={() => setShowFx(s => !s)}>FX rates</button>}
          </span>
        )}
        <span style={{ marginLeft:'auto', fontSize:'13px', color:'#374151' }}>
          Total <b>{shownCcy} {Math.round(total).toLocaleString()}</b>
          {delta !== null && <span style={{ marginLeft:'8px', color: delta > 0 ? '#dc2626' : '#16a34a', fontSize:'12px' }}>{delta > 0 ? '▲' : '▼'} {Math.abs(delta)}% vs {prev.label}</span>}
        </span>
        <button style={{ ...nav, fontSize:'12px', background: demo ? '#fef3c7' : '#fff' }} onClick={() => setDemo(d => !d)}>{demo ? 'Hide sample data' : 'Preview with sample data'}</button>
        {total > 0 && <>
          <button style={{ ...nav, fontSize:'12px' }} onClick={csv}>⬇ CSV</button>
          <button style={{ ...nav, fontSize:'12px' }} onClick={ppt}>⬇ PPT</button>
        </>}
      </div>
      {demo && <div style={{ background:'#fef3c7', color:'#92400e', fontSize:'12px', padding:'6px 10px', borderRadius:'6px', marginBottom:'10px' }}>Showing made-up sample data for preview only. Nothing is saved, and exports will contain this sample data.</div>}
      {mode === GROUP && showFx && (
        <div style={{ background:'#f9fafb', border:'1px solid #e5e7eb', borderRadius:'8px', padding:'10px 12px', marginBottom:'12px', fontSize:'12px', display:'flex', gap:'14px', flexWrap:'wrap', alignItems:'center' }}>
          <span style={{ color:'#6b7280' }}>Indicative rate to {REPORT_CCY} (saved on this browser):</span>
          {currencies.filter(c => c !== REPORT_CCY).map(c => (
            <label key={c}>1 {c} = <input type="number" step="0.0001" value={fx[c] ?? 1} onChange={e => saveFx({ ...fx, [c]: Number(e.target.value) || 0 })} style={{ width:'80px', padding:'3px 6px', border:'1px solid #d1d5db', borderRadius:'6px' }} /> {REPORT_CCY}</label>
          ))}
        </div>
      )}
      {view === 'supplier' && topShare >= 30 && !loading && <div style={{ background:'#fef3c7', color:'#92400e', fontSize:'12px', padding:'6px 10px', borderRadius:'6px', marginBottom:'10px' }}>⚠ {bySupplier[0].name} accounts for {topShare}% of spend this period (concentration risk).</div>}
      {loading ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af' }}>Loading…</div>
        : (view === 'trend' ? trend.every(r => trendKeys.every(k => !r[k])) : barData.length === 0) ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af', fontSize:'14px' }}>No approved spend in this period.</div>
        : view === 'trend' ? (
          <div style={{ width:'100%', height:300 }}>
            <ResponsiveContainer><BarChart data={trend} margin={{ left: 0, right: 10 }}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={v => fmt(Number(v))} tick={{ fontSize: 11 }} width={55} />
              <Tooltip formatter={(v: any, n: any) => [`${shownCcy} ${Math.round(Number(v)).toLocaleString()}`, n]} /><Legend wrapperStyle={{ fontSize: 12 }} />
              {trendKeys.map((k, i) => <Bar key={k} dataKey={k} stackId="a" fill={COLORS[i % COLORS.length]} />)}
            </BarChart></ResponsiveContainer>
          </div>
        ) : (
          <div style={{ width:'100%', height:340 }}>
            <ResponsiveContainer><BarChart data={barData} margin={{ top: 24, right: 10, left: 0, bottom: 10 }}>
              <XAxis dataKey="name" interval={0} angle={barData.length > 5 ? -25 : 0} textAnchor={barData.length > 5 ? 'end' : 'middle'} height={barData.length > 5 ? 70 : 30} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => fmt(Number(v))} tick={{ fontSize: 11 }} width={55} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v: any) => [`${shownCcy} ${Math.round(Number(v)).toLocaleString()}`, 'Spend']} cursor={{ fill:'#f3f4f6' }} />
              <Bar dataKey="amount" radius={[4,4,0,0]} maxBarSize={70} label={{ position:'top', fontSize:11, formatter: (v: any) => fmt(Number(v)) }}>
                {barData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart></ResponsiveContainer>
          </div>
        )}
    </div>
  )
}
