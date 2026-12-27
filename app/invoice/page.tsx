'use client'
import { useEffect, useState } from 'react'
import { PRODUCT } from '@/lib/brand'

const fmt = (n: number, c: string) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: c, minimumFractionDigits: 2 }).format(n) } catch { return `${c} ${n.toFixed(2)}` } }

export default function InvoicePage() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    fetch(`/api/invoice?no=${encodeURIComponent(q.get('no') || '')}&companyId=${q.get('companyId') || ''}`).then(async r => { const j = await r.json().catch(() => ({})); r.ok ? setD(j) : setErr(j.error || 'Could not load') })
  }, [])
  if (err) return <div style={{ padding: 32 }}>{err}</div>
  if (!d) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  const { invoice: i, seller: s, buyer: b } = d
  const sub = i.subtotal != null ? Number(i.subtotal) : Number(i.amount) - Number(i.tax_amount || 0)
  const tax = Number(i.tax_amount || 0), split = i.tax_split || null
  const isTax = tax > 0
  const row = (l: string, v: string, bold = false) => <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontWeight: bold ? 700 : 400, borderTop: bold ? '1px solid #111' : undefined, marginTop: bold ? 6 : 0, paddingTop: bold ? 8 : 4 }}><span>{l}</span><span>{v}</span></div>
  return (
    <div style={{ maxWidth: 780, margin: '0 auto', padding: 24, fontSize: 13, color: '#111', background: '#fff' }}>
      <style>{`@media print { .noprint { display: none !important } body { background: #fff } aside, nav, .sidebar { display: none !important } }`}</style>
      <div className="noprint" style={{ marginBottom: 16 }}><button onClick={() => window.print()} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>Print / Save as PDF</button></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{isTax ? 'TAX INVOICE' : 'INVOICE'}</div>
          <div style={{ color: '#6b7280', marginTop: 2 }}>No. {i.invoice_no}</div>
        </div>
        <div style={{ textAlign: 'right', maxWidth: 340 }}>
          <div style={{ fontWeight: 700 }}>{s.name || '[Seller company name not set]'}</div>
          {s.address && <div style={{ whiteSpace: 'pre-wrap' }}>{s.address}</div>}
          {s.gstin && <div>GSTIN: {s.gstin}</div>}
          {s.pan && <div>PAN: {s.pan}</div>}
          {s.uen && <div>UEN: {s.uen}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginBottom: 24 }}>
        <div><div style={{ color: '#6b7280', fontSize: 11 }}>BILLED TO</div><div style={{ fontWeight: 700 }}>{b.name}</div>{b.address && <div style={{ whiteSpace: 'pre-wrap' }}>{b.address}</div>}{b.gstin && <div>GSTIN: {b.gstin}</div>}</div>
        <div style={{ textAlign: 'right' }}><div>Issued: {i.issued_on}</div><div>Due: {i.due_on}</div><div>Status: {i.status === 'paid' ? `Paid${i.paid_on ? ' on ' + i.paid_on : ''}` : 'Unpaid'}</div></div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
        <thead><tr><th style={{ textAlign: 'left', borderBottom: '1px solid #111', padding: '6px 0' }}>Description</th>{s.sac && isTax && <th style={{ textAlign: 'left', borderBottom: '1px solid #111' }}>SAC</th>}<th style={{ textAlign: 'right', borderBottom: '1px solid #111' }}>Amount</th></tr></thead>
        <tbody><tr><td style={{ padding: '10px 0' }}>{PRODUCT} subscription{i.period_label ? ` · ${i.period_label}` : ''}</td>{s.sac && isTax && <td>{s.sac}</td>}<td style={{ textAlign: 'right' }}>{fmt(sub, i.currency)}</td></tr></tbody>
      </table>
      <div style={{ maxWidth: 320, marginLeft: 'auto' }}>
        {isTax && row('Subtotal', fmt(sub, i.currency))}
        {isTax && split && Number(split.igst) > 0 && row(i.tax_label || 'IGST', fmt(Number(split.igst), i.currency))}
        {isTax && split && Number(split.cgst) > 0 && row(`CGST ${i.tax_rate / 2}%`, fmt(Number(split.cgst), i.currency))}
        {isTax && split && Number(split.sgst) > 0 && row(`SGST ${i.tax_rate / 2}%`, fmt(Number(split.sgst), i.currency))}
        {row(`Total (${i.currency})`, fmt(Number(i.amount), i.currency), true)}
      </div>
      {i.currency !== 'INR' && <div style={{ marginTop: 16, color: '#6b7280' }}>Export of services: no GST charged. Please pay in the invoice currency; your bank may convert it.</div>}
      <div style={{ marginTop: 24, color: '#6b7280' }}>Payment by bank transfer. Quote the invoice number as the payment reference. Bank details are on the Billing screen.</div>
    </div>)
}
