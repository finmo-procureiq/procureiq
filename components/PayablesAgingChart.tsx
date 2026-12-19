'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/browser'
import { BUCKETS, ApItem, loadOpenAP } from '@/lib/ap'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

const COLORS = ['#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#991b1b']
const fmt = (n: number) => n >= 10000000 ? (n/10000000).toFixed(2)+' Cr' : n >= 100000 ? (n/100000).toFixed(2)+' L' : n >= 1000 ? (n/1000).toFixed(1)+'K' : String(Math.round(n))

export default function PayablesAgingChart({ companyIds, companiesMap }: { companyIds: string[]; companiesMap: Record<string, any> }) {
  const supabase = createClient()
  const [items, setItems] = useState<ApItem[]>([])
  const [rates, setRates] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<string>('GROUP')
  const key = companyIds.join(',')
  const REPORT = 'SGD'

  useEffect(() => {
    if (!companyIds.length) { setItems([]); setLoading(false); return }
    let off = false
    ;(async () => {
      setLoading(true)
      const today = new Date().toISOString().slice(0, 10)
      const [its, fx] = await Promise.all([
        loadOpenAP(supabase, companyIds, today),
        supabase.from('po_fx_rates').select('currency, rate').eq('reporting_currency', REPORT),
      ])
      if (off) return
      const m: Record<string, number> = { [REPORT]: 1 }
      ;(fx.data || []).forEach((r: any) => { m[r.currency] = Number(r.rate) })
      setRates(m); setItems(its); setLoading(false)
    })()
    return () => { off = true }
  }, [key])

  const currencies = Array.from(new Set(items.map(i => i.currency))).sort()
  const multi = currencies.length > 1
  const active = mode === 'GROUP' && multi ? 'GROUP' : (currencies.includes(mode) ? mode : (multi ? 'GROUP' : currencies[0] || REPORT))
  const shownCcy = active === 'GROUP' ? REPORT : active
  const conv = (i: ApItem): number | null => active === 'GROUP' ? (rates[i.currency] > 0 ? i.amount * rates[i.currency] : null) : (i.currency === active ? i.amount : null)
  const data = BUCKETS.map((name, b) => ({ name, amount: items.filter(i => i.bucket === b).reduce((s, i) => s + (conv(i) || 0), 0) }))
  const total = data.reduce((s, d) => s + d.amount, 0)
  const overdue = total - data[0].amount
  const missing = active === 'GROUP' ? currencies.filter(c => !(rates[c] > 0)) : []

  const btn = (a: boolean): React.CSSProperties => ({ padding:'6px 12px', border:'1px solid #e5e7eb', borderRadius:'8px', fontSize:'12px', cursor:'pointer', background: a ? '#2563eb' : '#fff', color: a ? '#fff' : '#374151', fontWeight: 500 })

  return (
    <div style={{ background:'#fff', border:'1px solid #e5e7eb', borderRadius:'12px', padding:'20px', marginBottom:'24px' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:'10px', marginBottom:'12px' }}>
        <div>
          <h2 style={{ fontSize:'15px', fontWeight:600, margin:0 }}>Payables Aging · {companyIds.length > 1 ? 'Group' : (companiesMap[companyIds[0]]?.code || '')}</h2>
          <div style={{ fontSize:'12px', color:'#6b7280', marginTop:'2px' }}>Open invoices and approved requests awaiting payment, by days past due (as of today)</div>
        </div>
        <div style={{ display:'flex', gap:'6px', flexWrap:'wrap', alignItems:'center' }}>
          {multi && <button style={btn(active === 'GROUP')} onClick={() => setMode('GROUP')}>Group ({REPORT})</button>}
          {multi && currencies.map(c => <button key={c} style={btn(active === c)} onClick={() => setMode(c)}>{c} only</button>)}
          <Link href="/ap-aging" style={{ fontSize:'12px', color:'#2563eb', marginLeft:'6px' }}>Full report →</Link>
        </div>
      </div>
      {loading ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af' }}>Loading…</div>
        : total === 0 ? <div style={{ padding:'40px', textAlign:'center', color:'#9ca3af', fontSize:'14px' }}>No open payables. 🎉</div> : (
        <>
          <div style={{ display:'flex', gap:'24px', flexWrap:'wrap', marginBottom:'8px', fontSize:'13px', color:'#374151' }}>
            <span>Total open <b>{shownCcy} {Math.round(total).toLocaleString()}</b></span>
            <span>Overdue <b style={{ color: overdue > 0 ? '#dc2626' : '#16a34a' }}>{shownCcy} {Math.round(overdue).toLocaleString()}</b> ({total ? Math.round(overdue / total * 100) : 0}%)</span>
          </div>
          {missing.length > 0 && <div style={{ background:'#fef3c7', color:'#92400e', fontSize:'12px', padding:'6px 10px', borderRadius:'6px', marginBottom:'8px' }}>No {missing.join(', ')} → {REPORT} rate saved, so those items are left out of the group total. Set it on the AP Aging screen.</div>}
          <div style={{ width:'100%', height:240 }}>
            <ResponsiveContainer>
              <BarChart data={data} margin={{ top: 20, right: 10 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={v => fmt(Number(v))} tick={{ fontSize: 11 }} width={55} />
                <Tooltip formatter={(v: any) => [`${shownCcy} ${Math.round(Number(v)).toLocaleString()}`, 'Open']} cursor={{ fill:'#f3f4f6' }} />
                <Bar dataKey="amount" radius={[4,4,0,0]} label={{ position:'top', fontSize:11, formatter: (v: any) => Number(v) ? fmt(Number(v)) : '' }}>
                  {data.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
