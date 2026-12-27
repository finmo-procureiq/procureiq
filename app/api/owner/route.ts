import { NextRequest, NextResponse } from 'next/server'
import { ownerCtx } from '@/lib/owner'
import { generateMonthlyInvoices, applyAddon, priceFor, maybeUnfreeze, purgeClient, addDays } from '@/lib/billing'

export const dynamic = 'force-dynamic'
const today = () => new Date().toISOString().slice(0, 10)

// GET ?view=overview | ?view=client&id=  (platform owner only)
export async function GET(req: NextRequest) {
  const o = await ownerCtx()
  if (!o) return NextResponse.json({ error: 'Not available' }, { status: 403 })
  const { svc } = o
  const u = new URL(req.url)
  const view = u.searchParams.get('view') || 'overview'

  const [{ data: plans }, { data: clients }, { data: links }, { data: invoices }] = await Promise.all([
    svc.from('plans').select('*').order('price_monthly'),
    svc.from('clients').select('*').order('created_at'),
    svc.from('client_companies').select('client_id, company_id'),
    svc.from('client_invoices').select('*').order('issued_on', { ascending: false }),
  ])
  const { data: allPrices } = await svc.from('plan_prices').select('*')
  const plansOut = (plans || []).map((p: any) => ({ ...p, prices: Object.fromEntries((allPrices || []).filter((r: any) => r.plan_id === p.id).map((r: any) => [r.currency, r])) }))
  const planMap: Record<string, any> = Object.fromEntries((plans || []).map((p: any) => [p.id, p]))
  const companyToClient: Record<string, string> = Object.fromEntries((links || []).map((l: any) => [l.company_id, l.client_id]))
  const { data: members } = await svc.from('company_members').select('user_id, company_id, roles, is_active').eq('is_active', true)
  const { data: pos } = await svc.from('purchase_orders').select('company_id, amount, currency, created_at, status')

  const usage: Record<string, any> = {}
  const u0 = (id: string) => (usage[id] ||= { entities: 0, users: new Set<string>(), requests: 0, spend: {} as Record<string, number>, last: '' })
  for (const l of links || []) u0(l.client_id).entities++
  for (const m of members || []) { const c = companyToClient[m.company_id]; if (c) u0(c).users.add(m.user_id) }
  for (const p of pos || []) {
    const c = companyToClient[p.company_id]; if (!c) continue
    const x = u0(c); x.requests++
    if (['approved', 'closed'].includes(p.status)) x.spend[p.currency] = (x.spend[p.currency] || 0) + Number(p.amount)
    if (String(p.created_at) > x.last) x.last = String(p.created_at)
  }
  const billing = (cid: string) => {
    const inv = (invoices || []).filter((i: any) => i.client_id === cid && i.status !== 'void')
    const open = inv.filter((i: any) => i.status === 'issued')
    const overdue = open.filter((i: any) => i.due_on < today())
    const sum = (a: any[]) => a.reduce((t, i) => t + Number(i.amount), 0)
    const paid = inv.filter((i: any) => i.status === 'paid').sort((a: any, b: any) => String(b.paid_on).localeCompare(String(a.paid_on)))[0]
    return { outstanding: sum(open), overdueAmount: sum(overdue), overdueCount: overdue.length, openCount: open.length, lastPaidOn: paid?.paid_on || null,
      state: overdue.length ? 'overdue' : open.length ? 'due' : inv.length ? 'paid_up' : 'no_invoices' }
  }
  const price = (c: any) => c.custom_price != null ? Number(c.custom_price) : Number(priceFor(planMap[c.plan_id], allPrices || [], c.currency || 'INR')?.price_monthly || 0)
  const cur = (c: any) => c.currency || 'INR'
  const row = (c: any) => {
    const x = usage[c.id] || { entities: 0, users: new Set(), requests: 0, spend: {}, last: '' }
    return { ...c, plan: priceFor(planMap[c.plan_id], allPrices || [], c.currency || 'INR'), monthly_price: price(c), price_currency: cur(c),
      entities: x.entities, users: x.users.size, requests: x.requests, spend: x.spend, last_activity: x.last || null, billing: billing(c.id) }
  }

  if (view === 'client') {
    const id = u.searchParams.get('id') || ''
    const c = (clients || []).find((x: any) => x.id === id)
    if (!c) return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    const ids = (links || []).filter((l: any) => l.client_id === id).map((l: any) => l.company_id)
    const { data: cos } = await svc.from('companies').select('id, name, code, currency, country, is_active').order('name')
    const mine = (cos || []).filter((x: any) => ids.includes(x.id))
    const free = (cos || []).filter((x: any) => !companyToClient[x.id])
    const mem = (members || []).filter((m: any) => ids.includes(m.company_id))
    const uids = Array.from(new Set(mem.map((m: any) => m.user_id)))
    const { data: prof } = uids.length ? await svc.from('user_profiles').select('id, full_name, email').in('id', uids) : { data: [] as any[] }
    const users = uids.map(uid => { const p = (prof || []).find((x: any) => x.id === uid); return { id: uid, name: p?.full_name || p?.email || uid, email: p?.email || '',
      roles: Array.from(new Set(mem.filter((m: any) => m.user_id === uid).flatMap((m: any) => m.roles || []))) } })
    return NextResponse.json({ client: row(c), entities: mine, unlinked: free, users, invoices: (invoices || []).filter((i: any) => i.client_id === id), plans: plansOut })
  }

  // Read-only support view of one client. Needs a typed reason; every use is written to the client's own audit trail.
  if (view === 'support') {
    const id = u.searchParams.get('id') || ''
    const reason = (u.searchParams.get('reason') || '').trim()
    if (reason.length < 5) return NextResponse.json({ error: 'Please type a reason (at least 5 characters)' }, { status: 400 })
    const c = (clients || []).find((x: any) => x.id === id)
    if (!c) return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    const ids = (links || []).filter((l: any) => l.client_id === id).map((l: any) => l.company_id)
    if (!ids.length) return NextResponse.json({ entities: [], requests: [], suppliers: {}, users: [], audit: [] })
    const { data: cos } = await svc.from('companies').select('id, name, code, currency').in('id', ids)
    const name = (cid: string) => (cos || []).find((x: any) => x.id === cid)?.code || ''
    const { data: pos } = await svc.from('purchase_orders').select('po_number, description, amount, currency, status, current_level, company_id, created_at').in('company_id', ids).order('created_at', { ascending: false }).limit(40)
    const { data: sup } = await svc.from('suppliers').select('status, company_id').in('company_id', ids)
    const suppliers: Record<string, number> = {}; for (const x of sup || []) suppliers[x.status || 'unknown'] = (suppliers[x.status || 'unknown'] || 0) + 1
    const mem = (members || []).filter((m: any) => ids.includes(m.company_id))
    const uids = Array.from(new Set(mem.map((m: any) => m.user_id)))
    const { data: prof } = uids.length ? await svc.from('user_profiles').select('id, full_name, email, last_login_at').in('id', uids) : { data: [] as any[] }
    const users = uids.map(uid => { const p = (prof || []).find((x: any) => x.id === uid); return { name: p?.full_name || p?.email || '', email: p?.email || '', last_login: p?.last_login_at || null, roles: Array.from(new Set(mem.filter((m: any) => m.user_id === uid).flatMap((m: any) => m.roles || []))) } })
    const { data: logs } = await svc.from('audit_log').select('company_id, user_name, action, entity_type, entity_ref, created_at').in('company_id', ids).order('created_at', { ascending: false }).limit(60)
    // Record the access in each of the client's entities (shows in their Audit Trail)
    const stamp = (cos || []).map((co: any) => ({ company_id: co.id, company_name: co.name, user_id: o.user.id, user_name: 'NodIQ platform support', user_email: o.user.email || 'support', user_role: 'PLATFORM_OWNER', action: 'SUPPORT_VIEW', entity_type: 'account', entity_ref: 'Read-only support view', new_values: { reason }, severity: 'warning' }))
    if (stamp.length) await svc.from('audit_log').insert(stamp)
    return NextResponse.json({
      entities: cos || [], suppliers, users,
      requests: (pos || []).map((x: any) => ({ po: x.po_number, entity: name(x.company_id), description: x.description, amount: x.amount, currency: x.currency, status: x.status, level: x.current_level, created: x.created_at })),
      audit: (logs || []).map((x: any) => ({ entity: name(x.company_id), who: x.user_name, action: x.action, type: x.entity_type, ref: x.entity_ref, at: x.created_at })),
    })
  }

  const { data: setRows } = await svc.from('platform_settings').select('key, value').in('key', ['bank_details', 'bank_details_inr', 'bank_details_usd', 'inr_per_usd', 'support_email', 'legal_sg_entity', 'legal_in_entity', 'inv_in_gstin', 'inv_in_address', 'inv_in_state', 'inv_in_sac', 'inv_in_pan', 'inv_sg_uen', 'inv_sg_address', 'inv_gst_rate', 'legal_dpo_email', 'legal_grievance_officer', 'legal_data_region'])
  const st = (k: string) => (setRows || []).find((r: any) => r.key === k)?.value || ''
  const rows = (clients || []).map(row)
  const live = rows.filter((r: any) => ['active', 'trial'].includes(r.status))
  const mrr: Record<string, number> = {}; for (const r of live) if (r.status === 'active') mrr[r.price_currency] = (mrr[r.price_currency] || 0) + r.monthly_price
  const out: Record<string, number> = {}; const ovd: Record<string, number> = {}
  for (const i of invoices || []) { if (i.status !== 'issued') continue; out[i.currency] = (out[i.currency] || 0) + Number(i.amount); if (i.due_on < today()) ovd[i.currency] = (ovd[i.currency] || 0) + Number(i.amount) }
  return NextResponse.json({ bank: { INR: st('bank_details_inr') || st('bank_details'), USD: st('bank_details_usd') }, inr_per_usd: Number(st('inr_per_usd')) || 0, support_email: st('support_email'), inv: { in_gstin: st('inv_in_gstin'), in_address: st('inv_in_address'), in_state: st('inv_in_state'), in_sac: st('inv_in_sac'), in_pan: st('inv_in_pan'), sg_uen: st('inv_sg_uen'), sg_address: st('inv_sg_address'), gst_rate: st('inv_gst_rate') }, legal: { sg: st('legal_sg_entity'), india: st('legal_in_entity'), dpo: st('legal_dpo_email'), grievance: st('legal_grievance_officer'), region: st('legal_data_region') }, clients: rows, plans: plansOut, totals: { clients: rows.length, active: rows.filter((r: any) => r.status === 'active').length, trial: rows.filter((r: any) => r.status === 'trial').length, mrr, outstanding: out, overdue: ovd } })
}

// POST { action, ... }  (platform owner only)
export async function POST(req: NextRequest) {
  const o = await ownerCtx()
  if (!o) return NextResponse.json({ error: 'Not available' }, { status: 403 })
  const { svc } = o
  const b = await req.json().catch(() => ({}))
  const fail = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })
  const num = (v: any) => (v === '' || v == null ? null : Number(v))
  try {
    switch (b.action) {
      case 'client_save': {
        const rec: any = { name: String(b.name || '').trim(), contact_name: b.contact_name || null, contact_email: b.contact_email || null, plan_id: b.plan_id || null, currency: String(b.currency || 'INR').toUpperCase(),
          custom_price: num(b.custom_price), ...(typeof b.billing_exempt === 'boolean' ? { billing_exempt: b.billing_exempt } : {}), ...(typeof b.require_2fa === 'boolean' ? { require_2fa: b.require_2fa } : {}), status: b.status || 'active', ...(b.started_on ? { started_on: b.started_on } : {}), billing_cycle: b.billing_cycle || 'monthly', notes: b.notes || null }
        if (!rec.name) return fail('Client name is required')
        if (b.id) { const { data: prev } = await svc.from('clients').select('suspended_reason, closed_at').eq('id', b.id).maybeSingle(); rec.suspended_reason = rec.status === 'suspended' ? (prev?.suspended_reason || 'manual') : rec.status === 'closed' ? 'closed' : null; if (rec.status !== 'closed') { rec.closed_at = null; rec.purge_after = null } else if (!prev?.closed_at) { rec.closed_at = new Date().toISOString(); rec.purge_after = addDays(today(), 30) } }
        const r = b.id ? await svc.from('clients').update(rec).eq('id', b.id).select().single() : await svc.from('clients').insert(rec).select().single()
        if (r.error) return fail(r.error.message)
        return NextResponse.json({ ok: true, id: r.data.id })
      }
      case 'entity_link': {
        const { error } = await svc.from('client_companies').insert({ client_id: b.client_id, company_id: b.company_id })
        return error ? fail(error.message) : NextResponse.json({ ok: true })
      }
      case 'entity_unlink': {
        await svc.from('client_companies').delete().eq('client_id', b.client_id).eq('company_id', b.company_id)
        return NextResponse.json({ ok: true })
      }
      case 'entity_create': {
        if (!b.name || !b.code) return fail('Entity name and code are required')
        const { data, error } = await svc.from('companies').insert({ name: b.name, code: String(b.code).toUpperCase(), currency: b.currency || 'INR', country: b.country || null, is_active: true }).select().single()
        if (error) return fail(error.message)
        await svc.from('client_companies').insert({ client_id: b.client_id, company_id: data.id })
        return NextResponse.json({ ok: true, id: data.id })
      }
      case 'invoice_add': {
        if (!b.invoice_no || !b.due_on || b.amount == null) return fail('Invoice number, amount and due date are required')
        const { error } = await svc.from('client_invoices').insert({ client_id: b.client_id, invoice_no: String(b.invoice_no).trim(), period_label: b.period_label || null,
          amount: Number(b.amount), currency: b.currency || 'INR', issued_on: b.issued_on || today(), due_on: b.due_on, notes: b.notes || null })
        return error ? fail(error.message.includes('duplicate') ? 'That invoice number already exists for this client' : error.message) : NextResponse.json({ ok: true })
      }
      case 'invoice_run': {
        return NextResponse.json(await generateMonthlyInvoices(svc, { dryRun: b.dryRun !== false }))
      }
      case 'invoice_paid': {
        const { data: inv } = await svc.from('client_invoices').select('*').eq('id', b.id).maybeSingle()
        if (!inv) return fail('Invoice not found', 404)
        if (inv.status !== 'paid') await applyAddon(svc, inv, 1)
        await svc.from('client_invoices').update({ status: 'paid', paid_on: b.paid_on || today(), paid_amount: num(b.paid_amount) ?? inv.amount, payment_ref: b.payment_ref || null }).eq('id', b.id)
        const reopened = await maybeUnfreeze(svc, inv.client_id)
        return NextResponse.json({ ok: true, reopened })
      }
      case 'invoice_void': { const { data: vi } = await svc.from('client_invoices').select('client_id').eq('id', b.id).maybeSingle(); await svc.from('client_invoices').update({ status: 'void' }).eq('id', b.id); if (vi) await maybeUnfreeze(svc, vi.client_id); return NextResponse.json({ ok: true }) }
      case 'invoice_reopen': {
        const { data: inv } = await svc.from('client_invoices').select('*').eq('id', b.id).maybeSingle()
        if (inv?.status === 'paid') await applyAddon(svc, inv, -1)
        await svc.from('client_invoices').update({ status: 'issued', paid_on: null, paid_amount: null, payment_ref: null }).eq('id', b.id); return NextResponse.json({ ok: true }) }
      case 'settings_save': {
        const now = new Date().toISOString()
        const rows = [
          { key: 'bank_details_inr', value: String(b.bank_inr || '').slice(0, 2000), updated_at: now },
          { key: 'bank_details_usd', value: String(b.bank_usd || '').slice(0, 2000), updated_at: now },
          { key: 'support_email', value: String(b.support_email || '').trim().slice(0, 200), updated_at: now },
          { key: 'inr_per_usd', value: String(Number(b.inr_per_usd) > 0 ? Number(b.inr_per_usd) : ''), updated_at: now },
        ]
        await svc.from('platform_settings').upsert(rows, { onConflict: 'key' })
        return NextResponse.json({ ok: true })
      }
      case 'client_purge': {
        // Irreversible. Only for a closed client, and only after typing the client's name. deleteRecord removes the billing record too (test data).
        const { data: cl } = await svc.from('clients').select('id, name, status').eq('id', b.client_id).maybeSingle()
        if (!cl) return fail('Client not found')
        if (cl.status !== 'closed' && !b.force) return fail('Close the client first (set its status to closed).')
        if (String(b.confirm_name || '').trim() !== cl.name) return fail('Type the client name exactly to confirm')
        const counts = await purgeClient(svc, cl.id, { deleteRecord: !!b.delete_record })
        return NextResponse.json({ ok: true, deleted: counts })
      }
      case 'legal_save': {
        const now = new Date().toISOString(); const v = (x: any) => String(x || '').trim().slice(0, 600)
        await svc.from('platform_settings').upsert([
          { key: 'legal_sg_entity', value: v(b.sg), updated_at: now }, { key: 'legal_in_entity', value: v(b.india), updated_at: now },
          { key: 'legal_dpo_email', value: v(b.dpo), updated_at: now }, { key: 'legal_grievance_officer', value: v(b.grievance), updated_at: now },
          { key: 'legal_data_region', value: v(b.region), updated_at: now },
          ...(b.inv ? [['inv_in_gstin', 15], ['inv_in_address', 400], ['inv_in_state', 2], ['inv_in_sac', 10], ['inv_in_pan', 10], ['inv_sg_uen', 30], ['inv_sg_address', 400], ['inv_gst_rate', 5]].map(([k, n]: any) => ({ key: k, value: String(b.inv[k.replace('inv_', '')] ?? '').trim().slice(0, n), updated_at: now })) : [])], { onConflict: 'key' })
        return NextResponse.json({ ok: true })
      }
      case 'plan_save': {
        const rec: any = { name: String(b.name || '').trim(), max_entities: num(b.max_entities), max_users: num(b.max_users), is_active: b.is_active !== false }
        if (!rec.name) return fail('Plan name is required')
        const r = b.id ? await svc.from('plans').update(rec).eq('id', b.id).select().single() : await svc.from('plans').insert(rec).select().single()
        if (r.error) return fail(r.error.message)
        if (b.prices && typeof b.prices === 'object') {
          for (const [cur, v] of Object.entries(b.prices as Record<string, any>)) {
            await svc.from('plan_prices').upsert({ plan_id: r.data.id, currency: String(cur).toUpperCase(), price_monthly: Number(v?.price_monthly || 0), extra_user_price: Number(v?.extra_user_price || 0), extra_entity_price: Number(v?.extra_entity_price || 0) }, { onConflict: 'plan_id,currency' })
          }
        }
        return NextResponse.json({ ok: true })
      }
      default: return fail('Unknown action')
    }
  } catch (e: any) { return fail(String(e?.message || e).slice(0, 200), 500) }
}
