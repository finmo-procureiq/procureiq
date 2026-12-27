import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { isCompanyEmail, emailDomain, billingCurrencyFor, TRIAL_DAYS, ENTITY_CURRENCIES, COUNTRIES } from '@/lib/signup'
import { addDays, notifyOwners } from '@/lib/billing'
import { LEGAL_VERSION } from '@/lib/legal'

export const dynamic = 'force-dynamic'
const ISTYMD = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Calcutta' })); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// POST: a signed-in person with no organisation sets one up: client account (7-day trial), first entity, and Admin access.
export async function POST(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Please sign in first' }, { status: 401 })
  if (!isCompanyEmail(user.email)) return NextResponse.json({ error: 'Please sign up with your company email address. Personal email addresses such as Gmail or Outlook are not accepted.' }, { status: 400 })
  const b = await req.json().catch(() => ({}))
  const svc = createServiceClient()

  const { data: has } = await svc.from('company_members').select('id').eq('user_id', user.id).eq('is_active', true).limit(1)
  if (has?.length) return NextResponse.json({ ok: true, existing: true })

  // Someone from the same company domain is already on ProcureIQ: ask their Admin to add this person instead of opening a second account.
  const dom = emailDomain(user.email)
  const { data: peers } = await svc.from('user_profiles').select('id').ilike('email', '%@' + dom).neq('id', user.id).limit(50)
  if (peers?.length) {
    const { data: pm } = await svc.from('company_members').select('id').in('user_id', peers.map((p: any) => p.id)).eq('is_active', true).limit(1)
    if (pm?.length) return NextResponse.json({ error: 'Your company is already using ProcureIQ. Please ask your organisation\'s Admin to add your email, then sign in again.' }, { status: 409 })
  }
  const { data: sameDom } = await svc.from('clients').select('id').ilike('contact_email', '%@' + dom).limit(1)
  if (sameDom?.length) return NextResponse.json({ error: 'Your company is already using ProcureIQ. Please ask your organisation\'s Admin to add your email, then sign in again.' }, { status: 409 })

  const org = String(b.orgName || '').trim(), entityName = String(b.entityName || '').trim() || org
  let code = String(b.entityCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  const country = COUNTRIES.find(c => c.name === b.country)?.name
  const entCur = ENTITY_CURRENCIES.includes(String(b.entityCurrency)) ? String(b.entityCurrency) : null
  if (org.length < 2 || org.length > 80) return NextResponse.json({ error: 'Enter your organisation name' }, { status: 400 })
  if (code.length < 2) return NextResponse.json({ error: 'Enter a short entity code (2 to 6 letters or numbers)' }, { status: 400 })
  if (!country || !entCur) return NextResponse.json({ error: 'Choose your country and the entity currency' }, { status: 400 })
  if (b.acceptPrivacy !== true) return NextResponse.json({ error: 'Please give your consent to the Privacy Policy to continue' }, { status: 400 })
  if (b.acceptTerms !== true) return NextResponse.json({ error: 'Please accept the Terms of Service and the pricing to continue' }, { status: 400 })

  const { data: plan } = await svc.from('plans').select('id, name, is_active').eq('id', b.planId || '').maybeSingle()
  if (!plan || !plan.is_active) return NextResponse.json({ error: 'Choose a plan' }, { status: 400 })
  const currency = billingCurrencyFor(country)
  const { data: pr } = await svc.from('plan_prices').select('price_monthly').eq('plan_id', plan.id).eq('currency', currency).maybeSingle()
  if (!Number(pr?.price_monthly)) return NextResponse.json({ error: 'That plan is not available in your currency' }, { status: 400 })

  const today = ISTYMD()
  const { data: client, error: ce } = await svc.from('clients').insert({
    name: org, contact_name: user.user_metadata?.full_name || null, contact_email: user.email, plan_id: plan.id, currency,
    status: 'trial', billing_cycle: 'monthly', started_on: today, trial_ends_on: addDays(today, TRIAL_DAYS), require_2fa: true,
    terms_accepted_at: new Date().toISOString(), terms_accepted_by: user.id, signup_source: 'self_serve',
  }).select().single()
  if (ce || !client) return NextResponse.json({ error: ce?.message || 'Could not create your account' }, { status: 500 })

  let co: any = null, lastErr = ''
  for (let i = 0; i < 4 && !co; i++) {
    const tryCode = i === 0 ? code : code.slice(0, 4) + String(Math.floor(Math.random() * 90 + 10))
    const r = await svc.from('companies').insert({ name: entityName, code: tryCode, currency: entCur, country, is_active: true }).select().single()
    if (r.error) lastErr = r.error.message; else co = r.data
  }
  if (!co) { await svc.from('clients').delete().eq('id', client.id); return NextResponse.json({ error: lastErr || 'Could not create the entity' }, { status: 400 }) }
  await svc.from('client_companies').insert({ client_id: client.id, company_id: co.id })
  await svc.from('company_members').upsert({ user_id: user.id, company_id: co.id, roles: ['ADMIN', 'MAKER', 'L1', 'L2', 'L3', 'FINANCE'], is_active: true }, { onConflict: 'user_id,company_id' })
  await svc.from('audit_log').insert({ company_id: co.id, user_id: user.id, user_email: user.email, user_name: user.email, action: 'SELF_SERVE_SIGNUP', entity_type: 'organisation', entity_ref: client.id, new_values: { org, terms_version: LEGAL_VERSION, privacy_consent_version: LEGAL_VERSION, plan: plan.name, currency, trial_ends_on: client.trial_ends_on }, severity: 'info' }).then(() => {}, () => {})
  await notifyOwners(svc, 'New ProcureIQ sign-up', `${org} (${user.email}) started a 7-day free trial on the ${plan.name} plan, billed in ${currency}.`)
  return NextResponse.json({ ok: true, companyId: co.id })
}
