import LegalPage from '@/components/LegalPage'
import { getLegal, LEGAL_VERSION } from '@/lib/legal'
import { PRODUCT, COMPANY } from '@/lib/brand'
export const metadata = { title: 'Privacy Policy | ProcureIQ' }
export const revalidate = 300
const h: any = { fontSize: 19, margin: '26px 0 6px' }
const box: any = { background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 12, padding: '14px 16px', margin: '14px 0' }
const li: any = { margin: '4px 0' }

export default async function Privacy() {
  const L = await getLegal()
  const sg = L.sg || '[Singapore company name, registration number and address: to be added]'
  const ind = L.india || '[India company name, CIN and address: to be added]'
  const dpo = L.dpo ? <a href={'mailto:' + L.dpo} style={{ color: '#6d3fe0' }}>{L.dpo}</a> : '[privacy contact email: to be added]'
  const grv = L.grievance || '[Grievance Officer name and email: to be added]'
  const region = L.region || '[hosting region: to be added]'
  return (
    <LegalPage title="Privacy Policy" version={LEGAL_VERSION}>
      <div style={box}>
        <strong>In short.</strong> We collect your name and work email to let you sign in, and the business information your organisation enters so we can run {PRODUCT} for it. We use it only to provide and secure the service, bill for it and meet legal duties. We do not sell it or use it for advertising. You can ask to see, correct or delete it, or withdraw consent, at any time using the contact below.
      </div>

      <h2 style={h}>1. Who is responsible</h2>
      <p>For your account, sign-in and billing details, and for visitors to our website, we decide why and how the data is used (we are the &quot;controller&quot;, &quot;data fiduciary&quot; or &quot;organisation&quot;): the <strong>Singapore entity</strong>, {sg}, for customers billed in USD, and the <strong>India entity</strong>, {ind}, for customers billed in INR.</p>
      <p>For the business data your organisation enters (suppliers, requests, documents, approvals), your organisation is the controller and we act as its processor (&quot;data processor&quot; or &quot;data intermediary&quot;) and follow its instructions. Questions about that data should go to your organisation&apos;s Admin first.</p>
      <p><strong>Contact:</strong> {dpo}. <strong>India Grievance Officer:</strong> {grv}.</p>

      <h2 style={h}>2. What we collect and why</h2>
      <ul>
        <li style={li}><strong>Account and sign-in:</strong> your name, work email and profile picture from Google sign-in, your role in your organisation, and your two-step verification set-up. <em>Why:</em> to identify you, let you in and keep the account secure.</li>
        <li style={li}><strong>Organisation details:</strong> organisation and entity names, country, currency, plan, and the terms you accepted. <em>Why:</em> to set up and bill your account.</li>
        <li style={li}><strong>Business data your organisation enters:</strong> suppliers and their contacts, purchase requests, amounts, approvals, comments, payments and attached documents. <em>Why:</em> to provide the service.</li>
        <li style={li}><strong>Usage and audit records:</strong> sign-in times and actions taken in the app (the audit trail), and technical logs. <em>Why:</em> security, fraud prevention, support and your organisation&apos;s own audit needs.</li>
        <li style={li}><strong>Billing records:</strong> invoices, payments and the contact on your account. <em>Why:</em> to invoice and meet tax and accounting rules.</li>
        <li style={li}><strong>Messages you send us:</strong> the contact form on our website (name, email, message). <em>Why:</em> to reply to you.</li>
      </ul>
      <p>We do not knowingly collect sensitive personal data, and the service is not meant for anyone under 18.</p>

      <h2 style={h}>3. Our legal basis and your consent</h2>
      <p>We rely on <strong>your consent</strong> (given when you sign up, and which you can withdraw), on <strong>performing our contract</strong> with your organisation, on our <strong>legitimate interests</strong> in keeping the service secure and improving it, and on <strong>legal obligations</strong>, such as tax and accounting records. In India we process under your consent and for the legitimate uses the DPDP Act allows. In Singapore we process on your consent or where the PDPA permits. In the EU and UK we rely on the bases above (consent, contract, legitimate interests, legal obligation).</p>

      <h2 style={h}>4. Who we share data with (sub-processors)</h2>
      <p>We share data only with providers that help us run the service, under written terms, and only as needed:</p>
      <ul>
        <li style={li}><strong>Supabase:</strong> database, file storage and sign-in. Data region: {region}.</li>
        <li style={li}><strong>Render:</strong> application hosting.</li>
        <li style={li}><strong>Google:</strong> &quot;Sign in with Google&quot;.</li>
        <li style={li}><strong>Resend:</strong> sending email notifications and billing messages.</li>
        <li style={li}><strong>Your accounting system (for example Xero):</strong> only if your organisation connects it, and only the bills and files it chooses to send.</li>
        <li style={li}><strong>AI features:</strong> only if turned on for your organisation, the questions asked and the request data needed to answer are sent to our AI provider, Anthropic, to produce the answer. They are not used by us for advertising.</li>
      </ul>
      <p>We may also disclose data when the law requires, to protect rights and safety, or in a sale or restructuring of our business (with the same protections). We never sell personal data.</p>

      <h2 style={h}>5. Transfers outside your country</h2>
      <p>Our group, providers and support staff may be in Singapore, India and other countries, so data may be processed outside the country where you are. Where the law requires, we use safeguards such as contracts that bind the recipient to protect the data to a comparable standard (for transfers out of Singapore), standard contractual clauses (for the EU and UK), or the transfer rules under the DPDP Act (for India).</p>

      <h2 style={h}>6. How long we keep it</h2>
      <p>We keep account and business data while your organisation uses the service. After the account ends, your Admin can export data for 30 days, then we delete it, except billing and tax records, which we keep as long as the law requires, and backups, which are overwritten on a regular cycle. We delete or anonymise a person&apos;s account details when their organisation removes them, subject to the audit trail the organisation needs. We notify the person before erasure where the law requires.</p>

      <h2 style={h}>7. Security</h2>
      <p>We protect data with encryption in transit, access controls and row-level security that separate each customer&apos;s data, two-step verification for every user, private document storage, and an audit trail. No system is perfectly secure. If a breach affects personal data, we will tell the affected organisation without undue delay so it can meet its own duties, and we notify regulators and individuals where we are the responsible party and the law requires (for example within 3 calendar days to Singapore&apos;s PDPC once a breach is assessed as notifiable, and promptly to India&apos;s Data Protection Board and affected individuals).</p>
      <p><strong>Support access:</strong> to resolve a question or fault you raise, authorised {COMPANY} support staff can open a read-only view of your organisation&apos;s requests, users and audit trail. They cannot change your data from that view, they must record a reason, and each use is written to your organisation&apos;s Audit Trail so your Admin can see it.</p>

      <h2 style={h}>8. Your rights</h2>
      <p>Depending on where you are, you can ask us to: tell you what personal data we hold and how it is used; correct or complete it; erase it; give you a copy; restrict or object to some uses; and <strong>withdraw your consent</strong> (withdrawing is as easy as giving it: email us, or ask your Admin to remove your access). In India you can also nominate someone to exercise your rights if you die or cannot, and you can complain to us first and then to the Data Protection Board of India. In Singapore you can complain to the PDPC, and in the EU or UK to your data protection authority. We aim to reply within 30 days, and in any case within the time the law sets (in India, no more than 90 days). For data your organisation controls, we will pass your request to your organisation.</p>

      <h2 style={h}>9. Cookies</h2>
      <p>We use only essential cookies and local storage needed to keep you signed in and remember your selected organisation. We do not use advertising or tracking cookies.</p>

      <h2 style={h}>10. Changes</h2>
      <p>We will update this policy when our practices change and show the date at the top. For material changes we notify account holders by email or in the app.</p>
    </LegalPage>
  )
}
