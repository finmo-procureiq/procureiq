import LegalPage from '@/components/LegalPage'
import { getLegal, LEGAL_VERSION } from '@/lib/legal'
import { COMPANY, PRODUCT } from '@/lib/brand'
export const metadata = { title: 'Terms of Service | ProcureIQ' }
export const revalidate = 300
const h: any = { fontSize: 19, margin: '26px 0 6px' }

export default async function Terms() {
  const L = await getLegal()
  const sg = L.sg || '[Singapore company name, registration number and address: to be added]'
  const ind = L.india || '[India company name, CIN and address: to be added]'
  return (
    <LegalPage title="Terms of Service" version={LEGAL_VERSION}>
      <p>These terms are the agreement between your organisation (&quot;you&quot;, the &quot;Customer&quot;) and {COMPANY} for the {PRODUCT} web application (the &quot;Service&quot;). The person who signs up confirms they are authorised to accept them for the organisation.</p>

      <h2 style={h}>1. Who you are contracting with</h2>
      <p>If your organisation is billed in Indian rupees (INR), your contract is with <strong>{ind}</strong> (the &quot;India entity&quot;). Everyone else is billed in US dollars (USD) and contracts with <strong>{sg}</strong> (the &quot;Singapore entity&quot;). &quot;We&quot; means the entity you contract with. Each invoice names the entity that issued it.</p>

      <h2 style={h}>2. The Service and your plan</h2>
      <p>ProcureIQ provides purchase requests, approvals, supplier records, payables tracking and related tools. Your plan sets the number of entities and users included. You can add capacity from the Billing screen and change plan at any time; a change applies from the next invoice. We may improve or change features, but will not remove core features during a paid period without notice.</p>

      <h2 style={h}>3. Free trial</h2>
      <p>New organisations get a 7-day free trial with no payment details needed. When it ends, your first invoice is raised on the plan you chose. If you do not want to continue, stop using the Service before the trial ends and ask us to close the account.</p>

      <h2 style={h}>4. Fees, invoices and tax</h2>
      <p>Subscriptions are billed monthly in advance, on the same day each month (the day your free trial ends). Invoices are payable by bank transfer within 7 days of the invoice date, in the currency shown on the invoice. Extra users or entities are available once their add-on invoice is paid. Prices shown on the sign-up page exclude applicable taxes such as GST or VAT, which are added to the invoice where the law requires. You are responsible for bank charges and for any withholding tax you must deduct, so that we receive the full invoiced amount. We may change prices for future billing periods by giving at least 30 days&apos; notice.</p>

      <h2 style={h}>5. Late payment and pausing</h2>
      <p>We send payment reminders from 2 days before the due date. If an invoice is not paid by its due date, your organisation&apos;s account is paused automatically and reopens once we confirm payment. While paused, your data is kept but not accessible to your users, except that your Admin can open the Billing screen. We may close an account that stays unpaid for an extended period after giving notice.</p>

      <h2 style={h}>6. Your data and our role</h2>
      <p>You own the data you put into the Service (&quot;Customer Data&quot;). For personal data in Customer Data, you are the controller (or &quot;data fiduciary&quot; in India, or &quot;organisation&quot; in Singapore) and we act as your processor (&quot;data processor&quot; or &quot;data intermediary&quot;). We process it only to provide the Service and on your documented instructions, keep it confidential, apply the security measures in our Privacy Policy, use only the sub-processors listed there, help you respond to requests from individuals, tell you without undue delay if we become aware of a breach affecting it, and delete or return it when the contract ends. We process this personal data under this section and our Privacy Policy. If you need a separate data processing agreement, contact us.</p>
      <p>You are responsible for having a lawful basis and any required consents or notices for the personal data you enter (for example your suppliers&apos; contacts and your staff), for the accuracy of what you enter, and for managing who has access in your organisation.</p>

      <h2 style={h}>7. Security and sign-in</h2>
      <p>Each person must use their own sign-in. Two-step verification is required. You must keep your Admin list current and promptly remove people who leave. You are responsible for activity under your users&apos; accounts.</p>

      <h2 style={h}>8. Acceptable use</h2>
      <p>You must not misuse the Service, try to access other customers&apos; data, interfere with its operation, reverse engineer it, resell it, or use it for unlawful purposes. We may suspend access if needed to protect the Service or other customers.</p>

      <h2 style={h}>9. Intellectual property and confidentiality</h2>
      <p>We own the Service and its software. You get a limited, non-exclusive right to use it during the term. Each side must keep the other&apos;s confidential information confidential and use it only for this agreement.</p>

      <h2 style={h}>10. Availability and support</h2>
      <p>We work to keep the Service available and secure, but we do not guarantee uninterrupted or error-free operation. Support is by email. The Service is a workflow tool and does not provide accounting, tax or legal advice; approvals and payments remain your decisions.</p>

      <h2 style={h}>11. Liability</h2>
      <p>To the extent the law allows, neither side is liable for indirect or consequential loss, or loss of profit or data not caused by our breach of section 6, and our total liability is limited to the fees you paid in the 3 months before the claim. Nothing limits liability that cannot be limited by law.</p>

      <h2 style={h}>12. Term, ending and your data</h2>
      <p>The agreement runs until ended. You may stop at any time by asking us to close the account; fees already invoiced remain payable. Either side may end it for serious breach not fixed within 14 days of notice. After ending, you can export your data for 30 days; then we delete it, except records we must keep by law.</p>

      <h2 style={h}>13. Changes to these terms</h2>
      <p>We may update these terms. For material changes we give at least 30 days&apos; notice by email or in the app. Continued use after that means you accept them.</p>

      <h2 style={h}>14. Governing law</h2>
      <p>If you contract with the Singapore entity, these terms are governed by the laws of Singapore and disputes go to the courts of Singapore. If you contract with the India entity, they are governed by the laws of India and disputes go to the courts at the India entity&apos;s registered office. Both sides will first try to resolve a dispute in good faith.</p>

      <h2 style={h}>15. General</h2>
      <p>These terms and your order (your sign-up choices) are the whole agreement. If part is unenforceable the rest continues. Neither side is liable for delay caused by events beyond its control. Notices may be sent by email to the addresses on your account. You may not transfer the agreement without our consent, which we will not unreasonably withhold; we may transfer it to a group company or a successor.</p>
    </LegalPage>
  )
}
