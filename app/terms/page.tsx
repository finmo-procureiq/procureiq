import LegalPage from '@/components/LegalPage'
export const metadata = { title: 'Terms of Service | ProcureIQ' }
const h: any = { fontSize: 19, margin: '26px 0 6px' }
export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>These terms govern your organisation&apos;s use of ProcureIQ. By creating an account you accept them on behalf of your organisation.</p>
      <h2 style={h}>1. The service</h2>
      <p>ProcureIQ is a web application for purchase requests, approvals, supplier records and payables tracking. You choose a plan when you sign up. The plan sets how many entities and users you can have.</p>
      <h2 style={h}>2. Free trial</h2>
      <p>Every new organisation gets a 7-day free trial, with no payment details needed. When the trial ends, your first invoice is raised on the plan you chose.</p>
      <h2 style={h}>3. Fees and payment</h2>
      <p>Subscriptions are billed monthly in advance, on the same day each month (the day your free trial ends), in Indian rupees (INR) for customers in India and in US dollars (USD) for all others. Invoices are payable by bank transfer within 7 days of the invoice date. Extra users or entities beyond your plan are available after you pay the add-on invoice. Prices are shown before you sign up and may change for future billing periods with notice.</p>
      <h2 style={h}>4. Late payment</h2>
      <p>We send reminders from 2 days before the due date. If an invoice is not paid by its due date, your organisation&apos;s account is paused. It reopens when we confirm the payment. Your data is kept while an account is paused.</p>
      <h2 style={h}>5. Your data</h2>
      <p>Your data stays yours. We use it only to provide the service. You are responsible for the accuracy of what you enter and for managing who in your organisation has access.</p>
      <h2 style={h}>6. Acceptable use</h2>
      <p>Do not misuse the service, attempt to access other organisations&apos; data, or use it for unlawful purposes. Each person must use their own sign-in, protected by two-step verification.</p>
      <h2 style={h}>7. Availability and liability</h2>
      <p>We work to keep the service available but do not guarantee uninterrupted operation. To the extent the law allows, our liability is limited to the fees you paid in the 3 months before the claim.</p>
      <h2 style={h}>8. Ending the service</h2>
      <p>You may stop using ProcureIQ at any time. We may suspend or end access for breach of these terms.</p>
      <p style={{ marginTop: 28, color: '#6b7280', fontSize: 13 }}>This is a summary of terms in plain language and is to be reviewed by legal counsel before commercial launch.</p>
    </LegalPage>
  )
}
