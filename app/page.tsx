import type { Metadata } from 'next'
import ContactForm from '@/components/ContactForm'
import Logo from '@/components/Logo'
import PricingSection from '@/components/PricingSection'
import { createServiceClient } from '@/lib/supabase/server'
import { COMPANY, PRODUCT } from '@/lib/brand'

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://procureiq-gdja.onrender.com'

export const metadata: Metadata = {
  title: 'ProcureIQ | Procurement approvals, without the chasing',
  description: 'ProcureIQ is a procurement and approval platform for finance teams: multi-entity purchase requests, maker-checker approvals, supplier management, payables tracking and accounting integration.',
  keywords: ['ProcureIQ', 'procurement software', 'purchase approval workflow', 'maker checker', 'accounts payable', 'multi-entity approvals'],
  alternates: { canonical: SITE },
  openGraph: { title: 'ProcureIQ | Procurement approvals, without the chasing', description: 'Raise, approve and pay purchase requests across entities, with every step recorded.', url: SITE, siteName: 'ProcureIQ', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'ProcureIQ', description: 'Procurement approvals, without the chasing.' },
  robots: { index: true, follow: true },
}

const FEATURES = [
  { i: '🏢', t: 'Multi-entity by design', d: 'Run several companies in one place. Each entity keeps its own approvers, departments, suppliers and currency, with a group view on top.' },
  { i: '✅', t: 'Maker-checker approvals', d: 'Configurable L1 to L3 approval chains based on amount and department, with reminders, escalation and delegation so nothing stalls.' },
  { i: '🧾', t: 'Supplier management', d: 'Onboard and approve suppliers once, keep their details in one place and make sure every request names who is being paid and why.' },
  { i: '📊', t: 'Live spend and payables', d: 'Spend by department, entity and period, top suppliers and payables ageing, with CSV and PowerPoint downloads for management.' },
  { i: '🔗', t: 'Posts to your accounting system', d: 'Approved bills go to your accounting system against the right ledger account, with the invoice attached, as a draft or ready for payment.' },
  { i: '🛡️', t: 'Audit trail and access control', d: 'Every action is recorded. Role-based access means people only see the screens and entities they are meant to.' },
]

const STEPS = [
  { n: '1', t: 'Raise a request', d: 'A requester submits what is needed, the supplier, amount and department, with supporting documents attached.' },
  { n: '2', t: 'Approve in order', d: 'The right approvers are notified by email and act in sequence. Anything overdue is reminded and escalated automatically.' },
  { n: '3', t: 'Record the payment', d: 'Finance matches the supplier invoice, tracks what is due and records payments against the approved request.' },
  { n: '4', t: 'Post to the ledger', d: 'One click sends the bill, coded to the right account and with the invoice attached, into your accounting system.' },
]

const FAQ = [
  { q: 'Who is ProcureIQ for?', a: 'Finance and operations teams that approve spend across one or more companies and want a clear, auditable path from request to payment, without chasing people over email and spreadsheets.' },
  { q: 'Can it handle more than one company or currency?', a: 'Yes. Each entity has its own users, roles, departments and currency. Management can view the whole group together, converted to a single reporting currency.' },
  { q: 'Can it connect to our accounting system?', a: 'Yes. Approved bills can be pushed to your accounting system against the right ledger account with the supporting documents attached. Get in touch to confirm your system is supported.' },
  { q: 'How do people sign in?', a: 'With their company Google account. Access is limited to people an administrator has added, and each person only sees what their role allows.' },
  { q: 'Is our data safe?', a: 'Data is stored in a managed database with row-level security, attachments are kept private and every action is recorded in an audit log.' },
  { q: 'How do I get started?', a: 'Start the 7-day free trial: sign in with your company Google account, set up your organisation, choose a plan and you are in. No card is needed, and there is nobody to call.' },
  { q: 'How does billing work?', a: 'After the trial, you are invoiced monthly in advance and pay by bank transfer within 7 days, in INR for India and USD elsewhere. You can switch plans from the Billing screen at any time.' },
]

const css = `
.main-content{margin-left:0 !important;background:#fff !important}
html{scroll-behavior:smooth}
.hp{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1f1535;background:#fff;line-height:1.55}
.hp *{box-sizing:border-box}
.hp a{text-decoration:none;color:inherit}
.hp-wrap{max-width:1160px;margin:0 auto;padding:0 24px}
.hp-nav{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.88);backdrop-filter:blur(10px);border-bottom:1px solid #eee9f8}
.hp-nav .hp-wrap{display:flex;align-items:center;justify-content:space-between;height:64px}
.hp-logo{font-size:22px;font-weight:700;color:#3C2B5A;letter-spacing:-.4px}
.hp-logo span{color:#9B72F5}
.hp-links{display:flex;align-items:center;gap:26px;font-size:14.5px;color:#4b4560}
.hp-links a:hover{color:#3C2B5A}
.hp-btn{display:inline-block;padding:11px 20px;border-radius:10px;font-weight:600;font-size:14.5px;border:1.5px solid transparent;cursor:pointer;transition:all .15s;font-family:inherit}
.hp-btn-primary{background:#6d3fe0;color:#fff;box-shadow:0 6px 18px rgba(109,63,224,.28)}
.hp-btn-primary:hover:not(:disabled){background:#5a30c4;transform:translateY(-1px)}
.hp-btn-primary:disabled{opacity:.7;cursor:default}
.hp-btn-ghost{background:#fff;border-color:#d9d2ee;color:#3C2B5A}
.hp-btn-ghost:hover{border-color:#9B72F5}
.hp-hero{position:relative;overflow:hidden;background:linear-gradient(160deg,#2d1f47 0%,#3C2B5A 50%,#5b3fa0 100%);color:#fff}
.hp-hero:before{content:'';position:absolute;width:640px;height:640px;border-radius:50%;right:-180px;top:-220px;background:radial-gradient(circle,rgba(155,114,245,.5),rgba(155,114,245,0) 70%)}
.hp-hero .hp-wrap{position:relative;display:grid;grid-template-columns:1.05fr .95fr;gap:48px;align-items:center;padding-top:76px;padding-bottom:84px}
.hp-eyebrow{display:inline-block;font-size:12.5px;letter-spacing:1.4px;text-transform:uppercase;background:rgba(255,255,255,.12);padding:6px 12px;border-radius:30px;margin-bottom:18px}
.hp-hero h1{font-size:clamp(34px,4.6vw,56px);line-height:1.08;letter-spacing:-1.4px;margin:0 0 18px;font-weight:800}
.hp-hero h1 em{font-style:normal;color:#c6a9ff}
.hp-hero p.lead{font-size:clamp(16px,1.6vw,19px);opacity:.85;max-width:520px;margin:0 0 30px}
.hp-cta{display:flex;gap:12px;flex-wrap:wrap}
.hp-hero .hp-btn-ghost{background:transparent;border-color:rgba(255,255,255,.35);color:#fff}
.hp-hero .hp-btn-ghost:hover{border-color:#fff}
.hp-mock{background:#fff;color:#1f1535;border-radius:18px;padding:18px;box-shadow:0 30px 70px rgba(10,5,30,.45)}
.hp-mock-top{display:flex;gap:6px;margin-bottom:14px}.hp-mock-top i{width:10px;height:10px;border-radius:50%;background:#e5def5;display:block}
.hp-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
.hp-kpi{background:#f6f4fb;border-radius:10px;padding:10px 12px}.hp-kpi b{display:block;font-size:19px;color:#3C2B5A}.hp-kpi span{font-size:11px;color:#6b7280}
.hp-bars{display:flex;align-items:flex-end;gap:10px;height:110px;padding:6px 4px 0;border-bottom:1px solid #eee9f8;margin-bottom:12px}
.hp-bars div{flex:1;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#9B72F5,#6d3fe0)}
.hp-row-m{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;padding:8px 0;border-top:1px solid #f1eef9}
.hp-pill{font-size:11px;padding:3px 9px;border-radius:20px;font-weight:600}
.hp-ok{background:#dcfce7;color:#15803d}.hp-wait{background:#fef3c7;color:#b45309}
.hp-strip{background:#f6f4fb;border-bottom:1px solid #eee9f8}
.hp-strip .hp-wrap{display:flex;flex-wrap:wrap;gap:14px 34px;justify-content:center;padding-top:18px;padding-bottom:18px;font-size:14px;color:#5b5473;font-weight:500}
.hp-sec{padding:84px 0}
.hp-sec.alt{background:#faf9fd}
.hp-h2{font-size:clamp(26px,3.2vw,38px);letter-spacing:-.9px;line-height:1.15;margin:0 0 12px;color:#241a3d;font-weight:800;text-align:center}
.hp-sub{text-align:center;color:#6b6585;max-width:640px;margin:0 auto 46px;font-size:17px}
.hp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.hp-card{background:#fff;border:1px solid #ece7f7;border-radius:16px;padding:24px;transition:all .18s}
.hp-card:hover{border-color:#cdb8fa;box-shadow:0 14px 36px rgba(60,43,90,.1);transform:translateY(-2px)}
.hp-ic{width:46px;height:46px;border-radius:12px;background:#efeafb;display:flex;align-items:center;justify-content:center;font-size:22px;margin-bottom:14px}
.hp-card h3{margin:0 0 6px;font-size:18px;color:#241a3d}.hp-card p{margin:0;color:#625c7a;font-size:15px}
.hp-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;counter-reset:s}
.hp-step{position:relative;padding:22px;border-radius:16px;background:#fff;border:1px solid #ece7f7}
.hp-n{width:34px;height:34px;border-radius:50%;background:#6d3fe0;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;margin-bottom:12px}
.hp-step h3{margin:0 0 6px;font-size:17px}.hp-step p{margin:0;color:#625c7a;font-size:14.5px}
.hp-two{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.hp-panel{border-radius:18px;padding:30px}
.hp-panel h3{margin:0 0 14px;font-size:22px}
.hp-panel ul{margin:0;padding:0;list-style:none}.hp-panel li{padding:7px 0 7px 28px;position:relative;font-size:15px}
.hp-panel li:before{content:'✓';position:absolute;left:0;top:7px;font-weight:700}
.hp-p1{background:#3C2B5A;color:#fff}.hp-p1 li:before{color:#c6a9ff}
.hp-p2{background:#efeafb;color:#241a3d}.hp-p2 li:before{color:#6d3fe0}
.hp-faq{max-width:780px;margin:0 auto}
.hp-faq details{border:1px solid #ece7f7;border-radius:12px;background:#fff;margin-bottom:10px;padding:0 20px}
.hp-faq summary{cursor:pointer;font-weight:600;padding:16px 0;list-style:none;display:flex;justify-content:space-between;gap:14px;color:#241a3d}
.hp-faq summary::-webkit-details-marker{display:none}
.hp-faq summary:after{content:'+';font-size:22px;color:#6d3fe0;line-height:1}
.hp-faq details[open] summary:after{content:'–'}
.hp-faq details p{margin:0 0 16px;color:#625c7a;font-size:15px}
.hp-contact{display:grid;grid-template-columns:.9fr 1.1fr;gap:48px;align-items:start}
.hp-contact h2{text-align:left}.hp-contact .hp-sub{text-align:left;margin-left:0}
.hp-form{background:#fff;border:1px solid #ece7f7;border-radius:18px;padding:26px;box-shadow:0 18px 44px rgba(60,43,90,.08);position:relative}
.hp-form label{display:block;font-size:13px;font-weight:600;color:#3b3355;margin-bottom:14px}
.hp-form input,.hp-form textarea{display:block;width:100%;margin-top:6px;padding:11px 13px;border:1.5px solid #e2dcf1;border-radius:10px;font:inherit;font-size:15px;background:#fcfbff;color:#1f1535}
.hp-form input:focus,.hp-form textarea:focus{outline:none;border-color:#9B72F5;box-shadow:0 0 0 3px rgba(155,114,245,.18)}
.hp-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.hp-err{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;padding:10px 12px;border-radius:10px;font-size:13.5px;margin-bottom:14px}
.hp-done{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:18px;padding:40px 26px;text-align:center}.hp-done h3{margin:8px 0 6px;color:#166534}.hp-done p{margin:0;color:#4b5563}
.hp-foot{background:#241a3d;color:#c9c2dd;padding:34px 0;font-size:14px}
.hp-foot .hp-wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center}
.hp-foot .hp-logo{color:#fff;font-size:19px}
@media (max-width:960px){
 .hp-hero .hp-wrap{grid-template-columns:1fr;padding-top:52px;padding-bottom:58px}.hp-mock{transform:none;max-width:520px}
 .hp-grid{grid-template-columns:1fr 1fr}.hp-steps{grid-template-columns:1fr 1fr}.hp-two,.hp-contact{grid-template-columns:1fr}
 .hp-links a.hp-hide{display:none}
}
@media (max-width:600px){.hp-grid,.hp-steps,.hp-row{grid-template-columns:1fr}.hp-sec{padding:58px 0}.hp-links{gap:14px}}
`

export const revalidate = 300

async function getPlans() {
  try {
    const svc = createServiceClient()
    const { data: plans } = await svc.from('plans').select('id, name, max_entities, max_users').eq('is_active', true).order('price_monthly')
    const { data: pr } = await svc.from('plan_prices').select('plan_id, currency, price_monthly, extra_user_price').in('currency', ['INR', 'USD'])
    return (plans || []).map((p: any) => ({ ...p, prices: Object.fromEntries((pr || []).filter((r: any) => r.plan_id === p.id).map((r: any) => [r.currency, r])) }))
  } catch { return [] }
}

export default async function HomePage() {
  const plans = await getPlans()
  const ld = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'ProcureIQ', applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web', url: SITE,
    description: 'Procurement and approval platform with multi-entity purchase requests, maker-checker approvals, supplier management, payables tracking and accounting integration.',
  }
  return (
    <div className="hp">
      <style>{css}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />

      <header className="hp-nav">
        <div className="hp-wrap">
          <a href="/" aria-label="ProcureIQ home"><Logo size={36} /></a>
          <nav className="hp-links" aria-label="Main">
            <a href="#features" className="hp-hide">Features</a>
            <a href="#how" className="hp-hide">How it works</a>
            <a href="#pricing" className="hp-hide">Pricing</a>
            <a href="#faq" className="hp-hide">FAQ</a>
            <a href="#contact">Contact</a>
            <a href="/auth/login" className="hp-btn hp-btn-primary" style={{ padding: '9px 18px' }}>Sign in</a>
          </nav>
        </div>
      </header>

      <section className="hp-hero">
        <div className="hp-wrap">
          <div>
            <span className="hp-eyebrow">Procurement and approvals</span>
            <h1>Procurement approvals, <em>without the chasing.</em></h1>
            <p className="lead">Raise, approve and pay purchase requests across your companies, with every step recorded and approved bills flowing straight into your accounts.</p>
            <div className="hp-cta">
              <a href="/signup" className="hp-btn hp-btn-primary">Start 7-day free trial</a>
              <a href="#pricing" className="hp-btn hp-btn-ghost">See pricing</a>
            </div>
          </div>
          <div className="hp-mock" aria-hidden="true">
            <div className="hp-mock-top"><i /><i /><i /></div>
            <div className="hp-kpis">
              <div className="hp-kpi"><b>12</b><span>Awaiting approval</span></div>
              <div className="hp-kpi"><b>48</b><span>Approved this month</span></div>
              <div className="hp-kpi"><b>3</b><span>Overdue bills</span></div>
            </div>
            <div className="hp-bars">
              {[48, 72, 38, 90, 60, 78].map((h, i) => <div key={i} style={{ height: h + '%' }} />)}
            </div>
            <div className="hp-row-m"><span>Cloud hosting renewal</span><span className="hp-pill hp-ok">Approved</span></div>
            <div className="hp-row-m"><span>Consulting services</span><span className="hp-pill hp-wait">With L2</span></div>
            <div className="hp-row-m"><span>Office equipment</span><span className="hp-pill hp-ok">Posted to ledger</span></div>
          </div>
        </div>
      </section>

      <div className="hp-strip">
        <div className="hp-wrap"><span>✔ Multiple entities and currencies</span><span>✔ Email notifications and reminders</span><span>✔ Complete audit trail</span><span>✔ Sign in with Google</span></div>
      </div>

      <section className="hp-sec" id="features">
        <div className="hp-wrap">
          <h2 className="hp-h2">Everything between “we need this” and “it is paid”</h2>
          <p className="hp-sub">One workflow for requesters, approvers and finance, so spend is visible, approved by the right people and recorded properly.</p>
          <div className="hp-grid">
            {FEATURES.map(f => (
              <div className="hp-card" key={f.t}><div className="hp-ic">{f.i}</div><h3>{f.t}</h3><p>{f.d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="hp-sec alt" id="how">
        <div className="hp-wrap">
          <h2 className="hp-h2">How it works</h2>
          <p className="hp-sub">From a simple request to a posted bill in four steps.</p>
          <div className="hp-steps">
            {STEPS.map(s => (
              <div className="hp-step" key={s.n}><div className="hp-n">{s.n}</div><h3>{s.t}</h3><p>{s.d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="hp-sec">
        <div className="hp-wrap hp-two">
          <div className="hp-panel hp-p1">
            <h3>Connected to the tools you use</h3>
            <ul>
              <li>Accounting system: approved bills posted to the right ledger account</li>
              <li>Invoices attached automatically to every bill pushed</li>
              <li>Google sign-in for your team</li>
              <li>Email alerts for approvals, reminders and escalations</li>
              <li>CSV and PowerPoint downloads for management reporting</li>
            </ul>
          </div>
          <div className="hp-panel hp-p2">
            <h3>Built for control and trust</h3>
            <ul>
              <li>Role-based access, so people see only what they should</li>
              <li>Maker-checker separation on requests and payments</li>
              <li>Duplicate invoice checks before anything is pushed</li>
              <li>Private document storage and database-level security</li>
              <li>Every action recorded in an audit log</li>
            </ul>
          </div>
        </div>
      </section>

      <PricingSection plans={plans} />

      <section className="hp-sec alt" id="faq">
        <div className="hp-wrap">
          <h2 className="hp-h2">Frequently asked questions</h2>
          <p className="hp-sub">Quick answers before you get in touch.</p>
          <div className="hp-faq">
            {FAQ.map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </div>
      </section>

      <section className="hp-sec" id="contact">
        <div className="hp-wrap hp-contact">
          <div>
            <h2 className="hp-h2">Questions?</h2>
            <p className="hp-sub">Have a question before you start? Send us a note and we will reply by email.</p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, color: '#4b4560', fontSize: 15, lineHeight: 2 }}>
              <li>✉️ Your message goes straight to our team</li>
              <li>⏱️ We usually reply within one working day</li>
              <li>🔒 We only use your details to respond to you</li>
            </ul>
          </div>
          <ContactForm />
        </div>
      </section>

      <footer className="hp-foot">
        <div className="hp-wrap">
          <Logo size={32} dark />
          <span>© {new Date().getFullYear()} {COMPANY}. {PRODUCT} is a product of {COMPANY}. All rights reserved. · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></span>
          <a href="/auth/login" style={{ color: '#fff', fontWeight: 600 }}>Sign in →</a>
        </div>
      </footer>
    </div>
  )
}
