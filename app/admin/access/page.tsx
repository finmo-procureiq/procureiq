'use client'
import { useEffect, useState } from 'react'

type Ov = { scope: string; subject: string; route: string; allowed: boolean }

export default function AccessPage() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<'role' | 'user'>('user')
  const [uid, setUid] = useState('')
  const [saving, setSaving] = useState('')

  async function load() {
    const r = await fetch('/api/admin/access'); const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErr(j.error || 'Could not load'); return }
    setD(j); setUid(u => u || j.users?.[0]?.id || '')
  }
  useEffect(() => { load() }, [])

  async function set(scope: string, subject: string, route: string, allowed: boolean | null) {
    setSaving(scope + subject + route); setErr('')
    const r = await fetch('/api/admin/access', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scope, subject, route, allowed }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) setErr(j.error || 'Save failed')
    await load(); setSaving('')
  }

  if (err && !d) return <div style={{ padding: 28 }}>{err}</div>
  if (!d) return <div style={{ padding: 28, color: '#6b7280' }}>Loading…</div>

  const ovs: Ov[] = d.overrides
  const roleVal = (role: string, route: string) => {
    const o = ovs.find(x => x.scope === 'role' && x.subject === role && x.route === route)
    return { on: o ? o.allowed : d.defaults[route].includes(role), changed: !!o }
  }
  const user = d.users.find((u: any) => u.id === uid)
  const userState = (route: string) => ovs.find(x => x.scope === 'user' && x.subject === uid && x.route === route)
  const roleDefault = (route: string) => (user?.roles || []).some((r: string) => roleVal(r, route).on)

  const th: any = { textAlign: 'center', padding: '10px 8px', fontSize: 12, color: '#6b7280', fontWeight: 600, borderBottom: '1px solid #e5e7eb' }
  const td: any = { padding: '11px 8px', borderBottom: '1px solid #f3f4f6', fontSize: 14 }
  const pill = (active: boolean): any => ({ padding: '8px 16px', borderRadius: 8, border: '1px solid ' + (active ? '#7c3aed' : '#e5e7eb'), background: active ? '#7c3aed' : '#fff', color: active ? '#fff' : '#374151', cursor: 'pointer', fontSize: 13, fontWeight: 600 })

  return (
    <div style={{ padding: 28, maxWidth: 940 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Access &amp; Permissions</h1>
      <p style={{ color: '#6b7280', fontSize: 14, margin: '4px 0 16px' }}>Choose which screens each role, or one person, can open. Changes apply the next time that person loads a page. Admin screens always stay Admin-only.</p>
      {err && <div style={{ background: '#fef2f2', color: '#991b1b', padding: '8px 12px', borderRadius: 8, fontSize: 13, marginBottom: 10 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button style={pill(tab === 'user')} onClick={() => setTab('user')}>By person</button>
        <button style={pill(tab === 'role')} onClick={() => setTab('role')}>By role</button>
      </div>

      {tab === 'role' && (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 16 }}>Screen</th>{d.roles.map((r: string) => <th key={r} style={th}>{r}</th>)}</tr></thead>
            <tbody>{d.screens.map((s: any) => (
              <tr key={s.route}>
                <td style={{ ...td, paddingLeft: 16, fontWeight: 600 }}>{s.label}</td>
                {d.roles.map((r: string) => {
                  const v = roleVal(r, s.route)
                  return <td key={r} style={{ ...td, textAlign: 'center', background: v.changed ? '#f5f3ff' : undefined }}>
                    <input type="checkbox" checked={v.on} disabled={r === 'ADMIN' || !!saving} title={r === 'ADMIN' ? 'Admin always has access' : v.changed ? 'Changed from default' : 'Default'}
                      onChange={e => set('role', r, s.route, e.target.checked === d.defaults[s.route].includes(r) ? null : e.target.checked)} />
                  </td>
                })}
              </tr>))}</tbody>
          </table>
          <div style={{ padding: '10px 16px', fontSize: 12, color: '#6b7280' }}>Purple cells differ from the built-in default. Tick back to the default to clear it.</div>
        </div>
      )}

      {tab === 'user' && (
        <div>
          <select value={uid} onChange={e => setUid(e.target.value)} style={{ padding: '10px 12px', border: '1px solid #e5e7eb', borderRadius: 8, fontSize: 14, minWidth: 320, marginBottom: 6 }}>
            {d.users.map((u: any) => <option key={u.id} value={u.id}>{u.name} ({u.roles.join(', ') || 'no role'})</option>)}
          </select>
          {user && <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>{user.email}</div>}
          <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 16 }}>Screen</th><th style={th}>From their role</th><th style={th}>Setting</th></tr></thead>
              <tbody>{d.screens.map((s: any) => {
                const o = userState(s.route); const base = roleDefault(s.route)
                const cur = o ? (o.allowed ? 'allow' : 'block') : 'default'
                return (
                  <tr key={s.route}>
                    <td style={{ ...td, paddingLeft: 16, fontWeight: 600 }}>{s.label}</td>
                    <td style={{ ...td, textAlign: 'center', color: base ? '#16a34a' : '#9ca3af' }}>{base ? 'Allowed' : 'No access'}</td>
                    <td style={{ ...td, textAlign: 'center' }}>
                      <select value={cur} disabled={!!saving} onChange={e => set('user', uid, s.route, e.target.value === 'default' ? null : e.target.value === 'allow')}
                        style={{ padding: '6px 8px', border: '1px solid ' + (cur === 'default' ? '#e5e7eb' : '#7c3aed'), borderRadius: 6, fontSize: 13, background: cur === 'default' ? '#fff' : '#f5f3ff' }}>
                        <option value="default">Follow role</option>
                        <option value="allow">Always allow</option>
                        <option value="block">Always block</option>
                      </select>
                    </td>
                  </tr>)
              })}</tbody>
            </table>
          </div>
        </div>
      )}
      <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 14 }}>This controls which screens appear and open. What each person can do on a screen (approve, push to Xero and so on) still follows their role and the database rules.</p>
    </div>
  )
}
