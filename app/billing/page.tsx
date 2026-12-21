'use client'
import { useEffect, useState } from 'react'

const money = (n: number, c: string) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: c || 'INR', maximumFractionDigits: 0 }).format(n) } catch { return `${c} ${n}` } }
const th: any = { textAlign: 'left', fontSize: 11, color: '#6b7280', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid #e5e7eb' }
const td: any = { padding: '10px', fontSize: 13, borderBottom: '1px solid #f3f4f6' }

export default function BillingPage() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const cid = () => localStorage.getItem('activeCompanyId') || ''
  const load = () => fetch('/api/billing?companyId=' + cid()).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) setErr(j.error || 'Could not load'); else setD(j) })
  useEffect(() => { load() }, [])
  async function addon(type: 'user' | 'entity') {
    const r = await fetch('/api/billing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyId: cid(), type, qty: 1 }) })
    const j = await r.json().catch(() => ({}))
    setNote(r.ok ? `${j.existing ? 'You already have an unpaid' : 'Created'} add-on invoice ${j.invoice_no}. The extra ${type} is available once it is paid.` : (j.error || 'Failed'))
    load()
  }
  if (err) return <div style={{ padding: 32 }}>{err}</div>
  if (!d) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  if (!d.client) return <div style={{ padding: 32, color: '#6b7280' }}>No billing account is linked to this organisation yet.</div>
  const today = new Date().toISOString().slice(0, 10)
  const due = d.invoices.filter((i: any) => i.status === 'issued')
  const total = due.reduce((t: number, i: any) => t + Number(i.amount), 0)
  return (
    <div style={{ padding: 28, maxWidth: 900 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Billing</h1>
      <p style={{ color: '#6b7280', fontSize: 14, margin: '4px 0 16px' }}>{d.client.name}{d.plan ? ` · ${d.plan.name} plan` : ''}{d.price ? ` · ${money(Number(d.price), d.plan?.currency || 'INR')} per month` : ''}</p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ flex: '1 1 200px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}><div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>AMOUNT DUE</div><div style={{ fontSize: 20, fontWeight: 700, color: total ? '#854d0e' : '#166534' }}>{total ? money(total, due[0].currency) : 'Nothing due'}</div></div>
        <div style={{ flex: '1 1 200px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 14 }}><div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>ACCOUNT</div><div style={{ fontSize: 20, fontWeight: 700, textTransform: 'capitalize' }}>{d.client.status}</div></div>
      </div>
      {d.usage && d.plan && (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Your usage</div>
          <div style={{ fontSize: 14 }}>Users: <strong>{d.usage.users}</strong>{d.plan.max_users != null ? ` of ${d.plan.max_users + d.usage.extra_users}` : ' (unlimited)'} &nbsp;·&nbsp; Entities: <strong>{d.usage.entities}</strong>{d.plan.max_entities != null ? ` of ${d.plan.max_entities + d.usage.extra_entities}` : ' (unlimited)'}</div>
          {(d.plan.max_users != null || d.plan.max_entities != null) && (
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {d.plan.max_users != null && d.plan.extra_user_price > 0 && <button onClick={() => addon('user')} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #7c3aed', background: '#fff', color: '#5b21b6', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>＋ Add 1 user ({money(d.plan.extra_user_price, d.plan.currency)}/month)</button>}
              {d.plan.max_entities != null && d.plan.extra_entity_price > 0 && <button onClick={() => addon('entity')} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #7c3aed', background: '#fff', color: '#5b21b6', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>＋ Add 1 entity ({money(d.plan.extra_entity_price, d.plan.currency)}/month)</button>}
            </div>)}
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>New users and entities beyond your plan can be added only after the add-on invoice is paid. Invoices for the month are raised on the 1st, in advance.</div>
          {note && <div style={{ marginTop: 8, fontSize: 13, color: '#4c1d95', background: '#f5f3ff', padding: '8px 10px', borderRadius: 8 }}>{note}</div>}
        </div>)}
      <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflowX: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Invoice', 'Period', 'Amount', 'Issued', 'Due', 'Status'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {d.invoices.length === 0 && <tr><td style={td} colSpan={6}><span style={{ color: '#9ca3af' }}>No invoices yet.</span></td></tr>}
            {d.invoices.map((i: any) => { const od = i.status === 'issued' && i.due_on < today; return (
              <tr key={i.invoice_no}><td style={{ ...td, fontWeight: 600 }}>{i.invoice_no}{i.kind === 'addon' ? ' (add-on)' : ''}</td><td style={td}>{i.period_label || '—'}</td><td style={td}>{money(i.amount, i.currency)}</td><td style={td}>{i.issued_on}</td>
                <td style={{ ...td, color: od ? '#991b1b' : undefined }}>{i.due_on}</td>
                <td style={td}>{i.status === 'paid' ? <span style={{ color: '#166534', fontWeight: 600 }}>Paid{i.paid_on ? ' on ' + i.paid_on : ''}</span> : od ? <span style={{ color: '#991b1b', fontWeight: 600 }}>Overdue</span> : <span style={{ color: '#854d0e', fontWeight: 600 }}>Due</span>}</td></tr>) })}
          </tbody>
        </table>
      </div>
      {d.bank_details
        ? <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 12, padding: 16 }}><div style={{ fontWeight: 700, marginBottom: 6 }}>How to pay</div><div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{d.bank_details}</div></div>
        : <div style={{ fontSize: 13, color: '#6b7280' }}>Payment details will be shared with your invoice.</div>}
    </div>)
}
