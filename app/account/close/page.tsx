'use client'
import { useEffect, useState } from 'react'

export default function AccountDataPage() {
  const [s, setS] = useState<any>(null)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState('')
  const cid = () => localStorage.getItem('activeCompanyId') || ''
  const load = () => fetch('/api/account?companyId=' + cid()).then(async r => { const j = await r.json().catch(() => ({})); r.ok ? setS(j) : setErr(j.error || 'Could not load') })
  useEffect(() => { load() }, [])
  async function close() {
    if (!window.confirm('Close this account now? Everyone in your organisation will lose access immediately. You can download your data for 30 days.')) return
    const r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyId: cid(), action: 'close', confirm }) })
    const j = await r.json().catch(() => ({})); if (!r.ok) { setMsg(j.error || 'Failed'); return }
    window.location.href = '/account/close'
  }
  if (err) return <div style={{ padding: 32 }}>{err}</div>
  if (!s) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  const closed = s.status === 'closed'
  const card: any = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 20, marginBottom: 16 }
  return (
    <div style={{ padding: 32, maxWidth: 640 }}>
      <h1 style={{ margin: '0 0 4px', fontSize: 22, color: '#3C2B5A' }}>Account &amp; data</h1>
      <p style={{ color: '#6b7280', fontSize: 14, marginTop: 0 }}>{s.name}</p>
      {closed && <div style={{ ...card, background: '#fef2f2', borderColor: '#fecaca' }}><b>This account is closed.</b> You can download your data until {s.purge_after || 'the deletion date'}. After that it is permanently deleted. To reopen the account before then, email support.</div>}
      <div style={card}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Download all your data</div>
        <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>One Excel file with every entity: suppliers, purchase orders, approvals, payments, users, the audit trail and your invoices from us. Files attached to requests are not included in the Excel file; ask us if you need them.</div>
        <a href={'/api/account?export=1&companyId=' + cid()} style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 8, background: '#7c3aed', color: '#fff', fontWeight: 600, textDecoration: 'none' }}>Download Excel file</a>
      </div>
      {!closed && (
        <div style={{ ...card, borderColor: '#fecaca' }}>
          <div style={{ fontWeight: 700, marginBottom: 4, color: '#991b1b' }}>Close this account</div>
          <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>Everyone in your organisation loses access straight away. You keep access to this page for 30 days to download your data; then everything is permanently deleted. Unpaid invoices stay payable. Download your data first.</div>
          <input value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Type CLOSE to confirm" style={{ padding: 8, border: '1px solid #d1d5db', borderRadius: 8, marginRight: 8 }} />
          <button onClick={close} disabled={confirm.trim().toUpperCase() !== 'CLOSE'} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: confirm.trim().toUpperCase() === 'CLOSE' ? '#b91c1c' : '#e5e7eb', color: '#fff', fontWeight: 600, cursor: 'pointer' }}>Close account</button>
          {msg && <div style={{ marginTop: 8, color: '#991b1b', fontSize: 13 }}>{msg}</div>}
        </div>)}
    </div>)
}
