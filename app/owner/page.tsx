'use client'
import { useEffect, useState } from 'react'

const CURRENCIES = ['INR', 'USD']
const money = (n: number, c: string) => { try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: c || 'INR', maximumFractionDigits: 0 }).format(n) } catch { return `${c} ${n}` } }
const moneyMap = (m: Record<string, number> | undefined) => { const e = Object.entries(m || {}).filter(([, v]) => v); return e.length ? e.map(([c, v]) => money(v, c)).join(' + ') : '0' }
const BADGE: Record<string, [string, string, string]> = {
  paid_up: ['Paid up', '#dcfce7', '#166534'], due: ['Invoice due', '#fef9c3', '#854d0e'], overdue: ['Overdue', '#fee2e2', '#991b1b'], no_invoices: ['No invoices', '#f3f4f6', '#4b5563'],
  active: ['Active', '#dcfce7', '#166534'], trial: ['Trial', '#dbeafe', '#1e40af'], suspended: ['Suspended', '#fee2e2', '#991b1b'], closed: ['Closed', '#f3f4f6', '#4b5563'],
  issued: ['Issued', '#fef9c3', '#854d0e'], paid: ['Paid', '#dcfce7', '#166534'], void: ['Void', '#f3f4f6', '#4b5563'] }
const Badge = ({ k }: { k: string }) => { const b = BADGE[k] || [k, '#f3f4f6', '#4b5563']; return <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: b[1], color: b[2] }}>{b[0]}</span> }
const inp: any = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, width: '100%', boxSizing: 'border-box' }
const btn = (primary = true): any => ({ padding: '8px 14px', borderRadius: 8, border: primary ? 'none' : '1px solid #d1d5db', background: primary ? '#7c3aed' : '#fff', color: primary ? '#fff' : '#374151', fontSize: 13, fontWeight: 600, cursor: 'pointer' })
const card: any = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 16 }
const th: any = { textAlign: 'left', fontSize: 11, color: '#6b7280', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid #e5e7eb', whiteSpace: 'nowrap' }
const td: any = { padding: '10px', fontSize: 13, borderBottom: '1px solid #f3f4f6', verticalAlign: 'top' }

async function api(body: any) {
  const r = await fetch('/api/owner', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Failed'); return j
}

export default function OwnerPage() {
  const [tab, setTab] = useState<'clients' | 'plans' | 'bank' | 'legal'>('clients')
  const [d, setD] = useState<any>(null)
  const [denied, setDenied] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [msg, setMsg] = useState('')

  async function load() {
    const r = await fetch('/api/owner?view=overview')
    if (r.status === 403) { setDenied(true); return }
    setD(await r.json())
  }
  useEffect(() => { load() }, [])

  if (denied) return <div style={{ padding: 32 }}>This area is not available.</div>
  if (!d) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  if (sel) return <ClientView id={sel} onBack={() => { setSel(null); load() }} />

  const t = d.totals
  const rate = Number(d.inr_per_usd) || 0
  const inUsd = (m: Record<string, number> | undefined) => { const x = m || {}; return (x.USD || 0) + (rate ? (x.INR || 0) / rate : 0) }
  const usdKpi = (m: Record<string, number>) => rate ? money(Math.round(inUsd(m)), 'USD') : moneyMap(m)
  const kpi = (label: string, v: string, tone = '#111827', sub = '') => (<div style={{ ...card, flex: '1 1 170px' }}><div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>{label}</div><div style={{ fontSize: 20, fontWeight: 700, color: tone, marginTop: 4 }}>{v}</div>{sub && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{sub}</div>}</div>)

  return (
    <div style={{ padding: 28, maxWidth: 1200 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Clients &amp; Billing</h1>
      <p style={{ color: '#6b7280', fontSize: 14, margin: '4px 0 16px' }}>Platform owner view: every client organisation, what they use, and whether they have paid.</p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        {kpi('CLIENTS', `${t.clients} (${t.active} active, ${t.trial} trial)`)}
        {kpi('MONTHLY RECURRING', usdKpi(t.mrr), '#7c3aed', rate ? moneyMap(t.mrr) : 'Set the INR/USD rate in Bank details to see USD')}
        {kpi('OUTSTANDING', usdKpi(t.outstanding), '#854d0e', rate ? moneyMap(t.outstanding) : '')}
        {kpi('OVERDUE', usdKpi(t.overdue), Object.keys(t.overdue).length ? '#991b1b' : '#166534', rate ? moneyMap(t.overdue) : '')}
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button style={btn(tab === 'clients')} onClick={() => setTab('clients')}>Clients</button>
        <button style={btn(tab === 'plans')} onClick={() => setTab('plans')}>Plans &amp; pricing</button>
        <button style={btn(tab === 'bank')} onClick={() => setTab('bank')}>Bank details</button>
        <button style={btn(tab === 'legal')} onClick={() => setTab('legal')}>Legal details</button>
      </div>
      {msg && <div style={{ background: '#fef2f2', color: '#991b1b', padding: '8px 12px', borderRadius: 8, fontSize: 13, marginBottom: 10 }}>{msg}</div>}

      {tab === 'clients' && <>
        <div style={{ ...card, overflowX: 'auto', padding: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>{['Client', 'Status', 'Plan', 'Price / month', 'Entities', 'Users', 'Requests', 'Last activity', 'Billing', 'Outstanding'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {d.clients.map((c: any) => {
                const p = c.plan; const eOver = p?.max_entities != null && c.entities > p.max_entities + (c.extra_entities || 0); const uOver = p?.max_users != null && c.users > p.max_users + (c.extra_users || 0)
                return (
                  <tr key={c.id} onClick={() => setSel(c.id)} style={{ cursor: 'pointer' }}>
                    <td style={{ ...td, fontWeight: 600, color: '#4c1d95' }}>{c.name}{c.contact_name ? <div style={{ fontWeight: 400, fontSize: 11, color: '#9ca3af' }}>{c.contact_name}</div> : null}</td>
                    <td style={td}><Badge k={c.status} /></td>
                    <td style={td}>{p?.name || <span style={{ color: '#9ca3af' }}>No plan</span>}</td>
                    <td style={td}>{c.monthly_price ? money(c.monthly_price, c.price_currency) : <span style={{ color: '#9ca3af' }}>Not set</span>}</td>
                    <td style={{ ...td, color: eOver ? '#991b1b' : undefined, fontWeight: eOver ? 700 : 400 }}>{c.entities}{p?.max_entities != null ? ` / ${p.max_entities + (c.extra_entities || 0)}` : ''}</td>
                    <td style={{ ...td, color: uOver ? '#991b1b' : undefined, fontWeight: uOver ? 700 : 400 }}>{c.users}{p?.max_users != null ? ` / ${p.max_users + (c.extra_users || 0)}` : ''}</td>
                    <td style={td}>{c.requests}</td>
                    <td style={td}>{c.last_activity ? String(c.last_activity).slice(0, 10) : '—'}</td>
                    <td style={td}><Badge k={c.billing.state} /></td>
                    <td style={td}>{c.billing.outstanding ? money(c.billing.outstanding, c.price_currency) : '—'}</td>
                  </tr>)
              })}
            </tbody>
          </table>
        </div>
        <RunInvoices reload={load} setMsg={setMsg} />
        <NewClient plans={d.plans} onDone={(id: string) => { load(); setSel(id) }} setMsg={setMsg} />
      </>}

      {tab === 'plans' && <Plans plans={d.plans} reload={load} setMsg={setMsg} />}
      {tab === 'bank' && <Bank initial={d} setMsg={setMsg} />}
      {tab === 'legal' && <Legal initial={d.legal || {}} inv={d.inv || {}} setMsg={setMsg} />}
    </div>
  )
}

function RunInvoices({ reload, setMsg }: any) {
  const [res, setRes] = useState<any>(null)
  const go = async (dry: boolean) => {
    if (!dry && !confirm('Create this month\'s invoices now? Clients\' Admins will be notified.')) return
    try { setRes(await api({ action: 'invoice_run', dryRun: dry })); setMsg(''); if (!dry) reload() } catch (e: any) { setMsg(e.message) }
  }
  return (
    <div style={{ ...card, marginTop: 14, maxWidth: 760 }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Monthly invoices</div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>Raised automatically every day for any client whose next billing date has arrived, a month in advance, on the same day each month (like Xero), for every active client with a price (plan price plus paid extra users and entities). Payment is due in 7 days. You can preview or run it by hand here; running twice in a month never duplicates an invoice.</div>
      <button style={btn(false)} onClick={() => go(true)}>Preview due invoices</button> <button style={btn()} onClick={() => go(false)}>Create now</button>
      {res && <div style={{ marginTop: 10, fontSize: 13 }}><strong>{res.period}</strong>{res.results.length === 0 && ' — no active clients'}
        {res.results.map((r: any, i: number) => <div key={i} style={{ padding: '3px 0', color: r.skipped ? '#9ca3af' : '#111827' }}>{r.client}: {r.skipped ? 'skipped (' + r.skipped + ')' : `${r.invoice_no} · ${money(r.amount, r.currency)} · due ${r.due_on}${r.created ? ' · created' : ' · preview only'}`}{r.error ? ' · ' + r.error : ''}</div>)}</div>}
    </div>)
}

function NewClient({ plans, onDone, setMsg }: any) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState<any>({ name: '', contact_name: '', contact_email: '', plan_id: '', status: 'trial' })
  if (!open) return <div style={{ marginTop: 14 }}><button style={btn()} onClick={() => setOpen(true)}>＋ Add client</button></div>
  return (
    <div style={{ ...card, marginTop: 14, maxWidth: 640 }}>
      <div style={{ fontWeight: 700, marginBottom: 10 }}>New client</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <input style={inp} placeholder="Company name *" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <input style={inp} placeholder="Contact person" value={f.contact_name} onChange={e => setF({ ...f, contact_name: e.target.value })} />
        <input style={inp} placeholder="Contact email" value={f.contact_email} onChange={e => setF({ ...f, contact_email: e.target.value })} />
        <select style={inp} value={f.plan_id} onChange={e => setF({ ...f, plan_id: e.target.value })}><option value="">No plan yet</option>{plans.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select style={inp} value={f.currency || 'INR'} onChange={e => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map(c => <option key={c} value={c}>Bill in {c}</option>)}</select>
        <select style={inp} value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="trial">Trial</option><option value="active">Active</option></select>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button style={btn()} onClick={async () => { try { const r = await api({ action: 'client_save', ...f }); onDone(r.id) } catch (e: any) { setMsg(e.message) } }}>Create client</button>
        <button style={btn(false)} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>After creating, add their first entity and ask their admin to sign in once with Google, then give them the Admin role from Users &amp; Roles.</div>
    </div>)
}

function Legal({ initial, inv, setMsg }: any) {
  const [iv, setIv] = useState<any>({ in_gstin: inv?.in_gstin || '', in_address: inv?.in_address || '', in_state: inv?.in_state || '', in_sac: inv?.in_sac || '', in_pan: inv?.in_pan || '', sg_uen: inv?.sg_uen || '', sg_address: inv?.sg_address || '', gst_rate: inv?.gst_rate || '18' })
  const [v, setV] = useState<any>({ sg: initial.sg || '', india: initial.india || '', dpo: initial.dpo || '', grievance: initial.grievance || '', region: initial.region || '' })
  const [ok, setOk] = useState(false)
  const set = (k: string, x: string) => { setV({ ...v, [k]: x }); setOk(false) }
  return (
    <div style={{ ...card, maxWidth: 680 }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Legal details shown on the Terms and Privacy pages</div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>Fill these in once your companies are registered. Until then the pages show a placeholder.</div>
      <label style={{ fontSize: 12 }}>Singapore company (name, registration number, address)<textarea style={{ ...inp, height: 60, fontFamily: 'inherit' }} value={v.sg} onChange={e => set('sg', e.target.value)} /></label>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>India company (name, CIN, registered address)<textarea style={{ ...inp, height: 60, fontFamily: 'inherit' }} value={v.india} onChange={e => set('india', e.target.value)} /></label>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>Privacy / Data Protection Officer email<input style={inp} value={v.dpo} onChange={e => set('dpo', e.target.value)} /></label>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>India Grievance Officer (name and email)<input style={inp} value={v.grievance} onChange={e => set('grievance', e.target.value)} /></label>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>Where the data is hosted (for example, Singapore)<input style={inp} value={v.region} onChange={e => set('region', e.target.value)} /></label>
      <div style={{ fontWeight: 700, margin: '18px 0 4px' }}>Invoice details (printed on client invoices)</div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>INR clients are invoiced by the India company; everyone else by the Singapore company. GST is added only to INR invoices and only once the India GSTIN is entered. Ask your chartered accountant to confirm the SAC code and rate before you rely on these invoices.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label style={{ fontSize: 12 }}>India GSTIN<input style={inp} maxLength={15} value={iv.in_gstin} onChange={e => { setIv({ ...iv, in_gstin: e.target.value.toUpperCase(), in_state: e.target.value.slice(0, 2) }); setOk(false) }} /></label>
        <label style={{ fontSize: 12 }}>India state code (first 2 digits of GSTIN)<input style={inp} maxLength={2} value={iv.in_state} onChange={e => { setIv({ ...iv, in_state: e.target.value }); setOk(false) }} /></label>
        <label style={{ fontSize: 12 }}>India PAN<input style={inp} maxLength={10} value={iv.in_pan} onChange={e => { setIv({ ...iv, in_pan: e.target.value.toUpperCase() }); setOk(false) }} /></label>
        <label style={{ fontSize: 12 }}>SAC code<input style={inp} value={iv.in_sac} onChange={e => { setIv({ ...iv, in_sac: e.target.value }); setOk(false) }} /></label>
        <label style={{ fontSize: 12 }}>GST rate %<input style={inp} value={iv.gst_rate} onChange={e => { setIv({ ...iv, gst_rate: e.target.value }); setOk(false) }} /></label>
        <label style={{ fontSize: 12 }}>Singapore UEN<input style={inp} value={iv.sg_uen} onChange={e => { setIv({ ...iv, sg_uen: e.target.value }); setOk(false) }} /></label>
      </div>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>India invoice address<textarea style={{ ...inp, height: 54, fontFamily: 'inherit' }} value={iv.in_address} onChange={e => { setIv({ ...iv, in_address: e.target.value }); setOk(false) }} /></label>
      <label style={{ fontSize: 12, display: 'block', marginTop: 8 }}>Singapore invoice address<textarea style={{ ...inp, height: 54, fontFamily: 'inherit' }} value={iv.sg_address} onChange={e => { setIv({ ...iv, sg_address: e.target.value }); setOk(false) }} /></label>
      <div><button style={{ ...btn(), marginTop: 12 }} onClick={async () => { try { await api({ action: 'legal_save', ...v, inv: iv }); setOk(true); setMsg('') } catch (e: any) { setMsg(e.message) } }}>Save</button>{ok && <span style={{ marginLeft: 10, fontSize: 12, color: '#166534' }}>Saved</span>}</div>
    </div>)
}

function Bank({ initial, setMsg }: any) {
  const [inr, setInr] = useState<string>(initial?.bank?.INR || '')
  const [usd, setUsd] = useState<string>(initial?.bank?.USD || '')
  const [rate, setRate] = useState<string>(initial?.inr_per_usd ? String(initial.inr_per_usd) : '')
  const [sup, setSup] = useState<string>(initial?.support_email || '')
  const [ok, setOk] = useState(false)
  const ph = 'Account name:\nBank:\nAccount no.:\nIFSC / SWIFT:\nPlease quote the invoice number as the payment reference.'
  return (
    <div style={{ ...card, maxWidth: 680 }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Bank details for client payments</div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>Each client&apos;s Admin sees the account that matches their billing currency, next to unpaid invoices. Clients billed in INR pay into the INR account; clients billed in USD pay into the USD account (they can send SGD, AUD and so on and their bank converts).</div>
      <div style={{ fontWeight: 600, fontSize: 13, margin: '8px 0 4px' }}>INR account (India)</div>
      <textarea style={{ ...inp, height: 120, fontFamily: 'inherit' }} value={inr} onChange={e => { setInr(e.target.value); setOk(false) }} placeholder={ph} />
      <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 4px' }}>USD account (everyone else)</div>
      <textarea style={{ ...inp, height: 120, fontFamily: 'inherit' }} value={usd} onChange={e => { setUsd(e.target.value); setOk(false) }} placeholder={ph} />
      <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 4px' }}>Exchange rate for the dashboard totals</div>
      <label style={{ fontSize: 13 }}>1 USD = <input style={{ ...inp, width: 90, display: 'inline-block' }} type="number" value={rate} onChange={e => { setRate(e.target.value); setOk(false) }} /> INR <span style={{ color: '#9ca3af', fontSize: 12 }}>(used only for the USD totals on this page; invoices stay in each client&apos;s currency)</span></label>
      <div style={{ fontWeight: 600, fontSize: 13, margin: '12px 0 4px' }}>Support email shown to paused accounts</div>
      <input style={inp} value={sup} onChange={e => { setSup(e.target.value); setOk(false) }} placeholder="billing@yourcompany.com" />
      <div><button style={{ ...btn(), marginTop: 12 }} onClick={async () => { try { await api({ action: 'settings_save', bank_inr: inr, bank_usd: usd, inr_per_usd: rate, support_email: sup }); setOk(true); setMsg('') } catch (e: any) { setMsg(e.message) } }}>Save</button>
      {ok && <span style={{ marginLeft: 10, fontSize: 12, color: '#166534' }}>Saved</span>}</div>
    </div>)
}

function Plans({ plans, reload, setMsg }: any) {
  const [rows, setRows] = useState<any[]>(plans.map((p: any) => ({ ...p })))
  const [nw, setNw] = useState<any>({ name: '', max_entities: '', max_users: '' })
  const save = async (p: any) => { try { await api({ action: 'plan_save', ...p }); setMsg(''); reload() } catch (e: any) { setMsg(e.message) } }
  const set = (i: number, k: string, v: any) => setRows(r => r.map((x, j) => j === i ? { ...x, [k]: v } : x))
  return (
    <div style={{ ...card, overflowX: 'auto' }}>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>Leave a limit empty for unlimited. Prices are per month. A client can also have its own custom price.</div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>{['Plan', 'Max entities', 'Max users', 'Active', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.id}>
              <td style={td}><input style={inp} value={p.name} onChange={e => set(i, 'name', e.target.value)} /></td>
              <td style={td}><input style={{ ...inp, width: 90 }} type="number" value={p.max_entities ?? ''} onChange={e => set(i, 'max_entities', e.target.value)} /></td>
              <td style={td}><input style={{ ...inp, width: 90 }} type="number" value={p.max_users ?? ''} onChange={e => set(i, 'max_users', e.target.value)} /></td>
              <td style={td}><input type="checkbox" checked={p.is_active} onChange={e => set(i, 'is_active', e.target.checked)} /></td>
              <td style={td}><button style={btn()} onClick={() => save(p)}>Save</button></td>
            </tr>))}
          <tr>
            <td style={td}><input style={inp} placeholder="New plan name" value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} /></td>
            <td style={td}><input style={{ ...inp, width: 90 }} type="number" value={nw.max_entities} onChange={e => setNw({ ...nw, max_entities: e.target.value })} /></td>
            <td style={td}><input style={{ ...inp, width: 90 }} type="number" value={nw.max_users} onChange={e => setNw({ ...nw, max_users: e.target.value })} /></td>
            <td style={td}></td>
            <td style={td}><button style={btn(false)} onClick={() => nw.name && save(nw)}>Add plan</button></td>
          </tr>
        </tbody>
      </table>
      <div style={{ fontWeight: 700, margin: '18px 0 4px' }}>Prices by currency</div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>A client is billed in its own currency using the matching row. Leave a currency at 0 if you do not sell in it.</div>
      {rows.filter((p: any) => p.id).map((p: any) => <PriceGrid key={p.id} p={p} save={save} />)}
    </div>)
}

function PriceGrid({ p, save }: any) {
  const [pr, setPr] = useState<any>(() => Object.fromEntries(CURRENCIES.map(c => [c, { price_monthly: p.prices?.[c]?.price_monthly ?? 0, extra_user_price: p.prices?.[c]?.extra_user_price ?? 0, extra_entity_price: p.prices?.[c]?.extra_entity_price ?? 0 }])))
  const set = (c: string, k: string, v: string) => setPr((x: any) => ({ ...x, [c]: { ...x[c], [k]: v } }))
  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, padding: 10, marginBottom: 10 }}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>{p.name}</div>
      <table style={{ borderCollapse: 'collapse' }}>
        <thead><tr>{['Currency', 'Price / month', 'Extra user / month', 'Extra entity / month'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{CURRENCIES.map(c => (
          <tr key={c}><td style={{ ...td, fontWeight: 600 }}>{c}</td>
            {['price_monthly', 'extra_user_price', 'extra_entity_price'].map(k => <td key={k} style={td}><input style={{ ...inp, width: 110 }} type="number" value={pr[c][k]} onChange={e => set(c, k, e.target.value)} /></td>)}</tr>))}</tbody>
      </table>
      <button style={{ ...btn(), marginTop: 8 }} onClick={() => save({ ...p, prices: pr })}>Save {p.name} prices</button>
    </div>)
}

function SupportView({ id }: { id: string }) {
  const [reason, setReason] = useState('')
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function open() {
    setBusy(true); setErr('')
    try { const r = await fetch('/api/owner?view=support&id=' + id + '&reason=' + encodeURIComponent(reason)); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Failed'); setD(j) } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }
  const when = (x: any) => x ? String(x).slice(0, 16).replace('T', ' ') : '—'
  return (
    <div style={{ ...card, marginBottom: 16, borderColor: '#c4b5fd' }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Support view <span style={{ fontWeight: 400, fontSize: 12, color: '#6b7280' }}>(read-only)</span></div>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 10 }}>See this client&apos;s requests, approval stages, suppliers, users and audit trail to help with a question. Nothing can be changed from here. Each use is recorded in the client&apos;s own Audit Trail with your reason.</div>
      {!d && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input style={{ ...inp, flex: '1 1 260px', width: 'auto' }} placeholder="Reason, e.g. client asked why a request is stuck" value={reason} onChange={e => setReason(e.target.value)} />
        <button style={btn()} disabled={busy || reason.trim().length < 5} onClick={open}>{busy ? 'Opening…' : 'Open support view'}</button>
      </div>}
      {err && <div style={{ color: '#991b1b', fontSize: 13, marginTop: 8 }}>{err}</div>}
      {d && <div>
        <div style={{ background: '#fef9c3', color: '#854d0e', fontSize: 12, padding: '6px 10px', borderRadius: 8, marginBottom: 10 }}>Viewing as platform support, read-only. Reason: {reason}. <button style={{ ...btn(false), padding: '3px 8px', fontSize: 12, marginLeft: 6 }} onClick={() => { setD(null); setReason('') }}>Close</button></div>
        <div style={{ fontSize: 12, color: '#374151', marginBottom: 8 }}><b>Entities:</b> {(d.entities || []).map((e: any) => e.code).join(', ') || '—'} &nbsp; <b>Suppliers:</b> {Object.entries(d.suppliers || {}).map(([k, v]) => `${v} ${k}`).join(', ') || '0'}</div>
        <div style={{ fontWeight: 600, fontSize: 13, margin: '10px 0 4px' }}>Users</div>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Name', 'Email', 'Roles', 'Last sign-in'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
          {(d.users || []).map((x: any, i: number) => <tr key={i}><td style={td}>{x.name}</td><td style={td}>{x.email}</td><td style={td}>{(x.roles || []).join(', ')}</td><td style={td}>{when(x.last_login)}</td></tr>)}</tbody></table></div>
        <div style={{ fontWeight: 600, fontSize: 13, margin: '10px 0 4px' }}>Latest requests (40)</div>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['Ref', 'Entity', 'Description', 'Amount', 'Status', 'Waiting at', 'Created'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
          {(d.requests || []).map((x: any, i: number) => <tr key={i}><td style={td}>{x.po}</td><td style={td}>{x.entity}</td><td style={td} title={x.description}>{String(x.description||'').length>90?String(x.description).slice(0,90)+'…':x.description}</td><td style={td}>{x.currency} {Number(x.amount).toLocaleString()}</td><td style={td}>{x.status}</td><td style={td}>{x.level || '—'}</td><td style={td}>{when(x.created)}</td></tr>)}</tbody></table></div>
        <div style={{ fontWeight: 600, fontSize: 13, margin: '10px 0 4px' }}>Audit trail (latest 60)</div>
        <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr>{['When', 'Entity', 'Who', 'Action', 'On'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead><tbody>
          {(d.audit || []).map((x: any, i: number) => <tr key={i}><td style={td}>{when(x.at)}</td><td style={td}>{x.entity}</td><td style={td}>{x.who}</td><td style={td}>{x.action}</td><td style={td}>{x.type} {x.ref || ''}</td></tr>)}</tbody></table></div>
      </div>}
    </div>
  )
}

function ClientView({ id, onBack }: { id: string; onBack: () => void }) {
  const [d, setD] = useState<any>(null)
  const [msg, setMsg] = useState('')
  const [f, setF] = useState<any>(null)
  const [inv, setInv] = useState<any>({ invoice_no: '', period_label: '', amount: '', due_on: '', currency: 'INR' })
  const [ent, setEnt] = useState<any>({ name: '', code: '', currency: 'INR', country: '' })
  const [paying, setPaying] = useState<string | null>(null)
  const [pay, setPay] = useState<any>({ paid_on: new Date().toISOString().slice(0, 10), payment_ref: '' })

  async function load() { const j = await (await fetch('/api/owner?view=client&id=' + id)).json(); setD(j); setF((x: any) => x || { ...j.client }) ; setInv((x: any) => ({ ...x, currency: j.client.price_currency || 'INR' })) }
  useEffect(() => { load() }, [id])
  const [saved, setSaved] = useState(false)
  const run = async (body: any, ok?: () => void) => { try { await api(body); setMsg(''); setSaved(true); setTimeout(() => setSaved(false), 2500); ok?.(); await load() } catch (e: any) { setMsg(e.message) } }
  if (!d || !f) return <div style={{ padding: 32, color: '#6b7280' }}>Loading…</div>
  const c = d.client, p = c.plan

  return (
    <div style={{ padding: 28, maxWidth: 1100 }}>
      <button style={btn(false)} onClick={onBack}>← All clients</button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0' }}><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{c.name}</h1><Badge k={c.status} /><Badge k={c.billing.state} /></div>
      {msg && <div style={{ background: '#fef2f2', color: '#991b1b', padding: '8px 12px', borderRadius: 8, fontSize: 13, marginBottom: 10 }}>{msg}</div>}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {[['Entities', `${c.entities}${p?.max_entities != null ? ' / ' + (p.max_entities + (c.extra_entities || 0)) : ''}`], ['Users', `${c.users}${p?.max_users != null ? ' / ' + (p.max_users + (c.extra_users || 0)) : ''}`], ['Requests', String(c.requests)], ['Approved spend', moneyMap(c.spend)], ['Last activity', c.last_activity ? String(c.last_activity).slice(0, 10) : '—'], ['Outstanding', c.billing.outstanding ? money(c.billing.outstanding, c.price_currency) : '0']].map(([l, v]) => (
          <div key={l} style={{ ...card, flex: '1 1 150px', padding: 12 }}><div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600 }}>{l.toUpperCase()}</div><div style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>{v}</div></div>))}
      </div>

      <SupportView id={id} />

      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Account &amp; pricing</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <label style={{ fontSize: 12 }}>Name<input style={inp} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
          <label style={{ fontSize: 12 }}>Contact person<input style={inp} value={f.contact_name || ''} onChange={e => setF({ ...f, contact_name: e.target.value })} /></label>
          <label style={{ fontSize: 12 }}>Contact email<input style={inp} value={f.contact_email || ''} onChange={e => setF({ ...f, contact_email: e.target.value })} /></label>
          <label style={{ fontSize: 12 }}>Plan<select style={inp} value={f.plan_id || ''} onChange={e => setF({ ...f, plan_id: e.target.value })}><option value="">No plan</option>{d.plans.map((x: any) => { const pp = x.prices?.[f.currency || 'INR']; return <option key={x.id} value={x.id}>{x.name}{pp?.price_monthly ? ` (${money(Number(pp.price_monthly), f.currency || 'INR')})` : ' (no price in this currency)'}</option> })}</select></label>
          <label style={{ fontSize: 12 }}>Billing currency<select style={inp} value={f.currency || 'INR'} onChange={e => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
          <label style={{ fontSize: 12 }}>Custom price / month in billing currency (optional)<input style={inp} type="number" value={f.custom_price ?? ''} onChange={e => setF({ ...f, custom_price: e.target.value })} /></label>
          <label style={{ fontSize: 12 }}>Billing starts on<input style={inp} type="date" value={f.started_on || ''} onChange={e => setF({ ...f, started_on: e.target.value })} /></label>
          <label style={{ fontSize: 12 }}>Status<select style={inp} value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="trial">Trial</option><option value="active">Active</option><option value="suspended">Suspended (blocks their users)</option><option value="closed">Closed</option></select></label>
        </div>
        <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}><input type="checkbox" checked={!!f.require_2fa} onChange={e => setF({ ...f, require_2fa: e.target.checked })} />Require two-step verification for all of this client&apos;s users</label>
        <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}><input type="checkbox" checked={!!f.billing_exempt} onChange={e => setF({ ...f, billing_exempt: e.target.checked })} />Exempt from billing (no invoices, never paused, no seat limits)</label>
        {f.trial_ends_on && f.status === 'trial' && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>Free trial ends on {f.trial_ends_on}.</div>}
        <label style={{ fontSize: 12, display: 'block', marginTop: 10 }}>Notes<textarea style={{ ...inp, height: 54 }} value={f.notes || ''} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
        <button style={{ ...btn(), marginTop: 10 }} onClick={() => run({ action: 'client_save', id, ...f })}>Save changes</button>{saved && <span style={{ marginLeft: 10, fontSize: 13, color: '#166534', fontWeight: 600 }}>✓ Saved</span>}
        {id && f.status === 'closed' && <div style={{ marginTop: 12, padding: 10, border: '1px solid #fecaca', background: '#fef2f2', borderRadius: 8, fontSize: 13 }}>This client is closed{f.purge_after ? `. Its data can be deleted after ${f.purge_after}` : ''}. <button style={{ ...btn(false), marginLeft: 8, color: '#991b1b', borderColor: '#fecaca' }} onClick={() => { const n = window.prompt('This permanently deletes ALL of this client\'s data and sign-ins. It cannot be undone. Type the client name exactly to confirm:'); if (n) run({ action: 'client_purge', client_id: id, confirm_name: n }) }}>Delete all data…</button></div>}
        {f.status === 'suspended' && <span style={{ fontSize: 12, color: '#991b1b', marginLeft: 10 }}>While suspended, this client&apos;s users see an &ldquo;Account on hold&rdquo; screen.</span>}
      </div>

      <div style={{ ...card, marginBottom: 16, overflowX: 'auto' }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Invoices &amp; payments</div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Invoice', 'Period', 'Amount', 'Issued', 'Due', 'Status', 'Paid on', 'Reference', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {d.invoices.length === 0 && <tr><td style={td} colSpan={9}><span style={{ color: '#9ca3af' }}>No invoices yet.</span></td></tr>}
            {d.invoices.map((i: any) => {
              const overdue = i.status === 'issued' && i.due_on < new Date().toISOString().slice(0, 10)
              return (<tr key={i.id}>
                <td style={{ ...td, fontWeight: 600 }}>{i.invoice_no}</td><td style={td}>{i.period_label || '—'}</td><td style={td}>{money(i.amount, i.currency)}</td>
                <td style={td}>{i.issued_on}</td><td style={{ ...td, color: overdue ? '#991b1b' : undefined, fontWeight: overdue ? 700 : 400 }}>{i.due_on}{overdue ? ' (overdue)' : ''}</td>
                <td style={td}><Badge k={i.status} /></td><td style={td}>{i.paid_on || '—'}</td><td style={td}>{i.payment_ref || '—'}</td>
                <td style={td}>
                  {i.status === 'issued' && (paying === i.id ? (
                    <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <input type="date" style={{ ...inp, width: 130 }} value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} />
                      <input style={{ ...inp, width: 120 }} placeholder="Reference" value={pay.payment_ref} onChange={e => setPay({ ...pay, payment_ref: e.target.value })} />
                      <button style={btn()} onClick={() => run({ action: 'invoice_paid', id: i.id, ...pay }, () => setPaying(null))}>Confirm</button>
                    </span>) : <><button style={btn()} onClick={() => setPaying(i.id)}>Mark paid</button> <button style={btn(false)} onClick={() => confirm('Void this invoice?') && run({ action: 'invoice_void', id: i.id })}>Void</button></>)}
                  {i.status === 'paid' && <button style={btn(false)} onClick={() => run({ action: 'invoice_reopen', id: i.id })}>Undo</button>}
                </td></tr>)
            })}
          </tbody>
        </table>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8, marginTop: 12 }}>
          <input style={inp} placeholder="Invoice no. *" value={inv.invoice_no} onChange={e => setInv({ ...inv, invoice_no: e.target.value })} />
          <input style={inp} placeholder="Period e.g. Jan 2027" value={inv.period_label} onChange={e => setInv({ ...inv, period_label: e.target.value })} />
          <input style={inp} type="number" placeholder="Amount *" value={inv.amount} onChange={e => setInv({ ...inv, amount: e.target.value })} />
          <input style={{ ...inp }} value={inv.currency} onChange={e => setInv({ ...inv, currency: e.target.value.toUpperCase() })} />
          <input style={inp} type="date" title="Due date" value={inv.due_on} onChange={e => setInv({ ...inv, due_on: e.target.value })} />
          <button style={btn()} onClick={() => run({ action: 'invoice_add', client_id: id, ...inv }, () => setInv({ ...inv, invoice_no: '', amount: '', period_label: '' }))}>Add invoice</button>
        </div>
        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>Record the invoice you issued, then mark it paid when the money arrives. Overdue shows automatically after the due date.</div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ ...card, flex: '1 1 420px' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Entities ({d.entities.length})</div>
          {d.entities.map((e: any) => (<div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13 }}><span><strong>{e.name}</strong> <span style={{ color: '#9ca3af' }}>{e.code} · {e.currency}</span></span>
            <button style={{ ...btn(false), padding: '3px 8px' }} onClick={() => confirm('Remove this entity from the client? Its data stays.') && run({ action: 'entity_unlink', client_id: id, company_id: e.id })}>Unlink</button></div>))}
          {d.unlinked.length > 0 && <div style={{ marginTop: 10 }}><select style={inp} defaultValue="" onChange={e => e.target.value && run({ action: 'entity_link', client_id: id, company_id: e.target.value })}><option value="">Link an existing entity…</option>{d.unlinked.map((e: any) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}</select></div>}
          <div style={{ marginTop: 10, fontSize: 12, fontWeight: 600 }}>Create a new entity for this client</div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 6, marginTop: 4 }}>
            <input style={inp} placeholder="Entity name" value={ent.name} onChange={e => setEnt({ ...ent, name: e.target.value })} />
            <input style={inp} placeholder="Code" value={ent.code} onChange={e => setEnt({ ...ent, code: e.target.value })} />
            <input style={inp} placeholder="Currency" value={ent.currency} onChange={e => setEnt({ ...ent, currency: e.target.value.toUpperCase() })} />
          </div>
          <button style={{ ...btn(), marginTop: 6 }} onClick={() => run({ action: 'entity_create', client_id: id, ...ent }, () => setEnt({ name: '', code: '', currency: 'INR', country: '' }))}>Create entity</button>
        </div>
        <div style={{ ...card, flex: '1 1 420px' }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Users ({d.users.length})</div>
          {d.users.length === 0 && <div style={{ fontSize: 13, color: '#9ca3af' }}>No users yet.</div>}
          {d.users.map((u: any) => (<div key={u.id} style={{ padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13 }}><strong>{u.name}</strong> <span style={{ color: '#9ca3af' }}>{u.email}</span><div style={{ fontSize: 11, color: '#7c3aed' }}>{u.roles.join(' · ')}</div></div>))}
        </div>
      </div>
    </div>)
}
