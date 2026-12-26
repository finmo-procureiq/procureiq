import LegalPage from '@/components/LegalPage'
export const metadata = { title: 'Privacy Policy | ProcureIQ' }
const h: any = { fontSize: 19, margin: '26px 0 6px' }
export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>This explains what ProcureIQ collects and how it is used.</p>
      <h2 style={h}>What we collect</h2>
      <p>Your name and work email from Google sign-in; the organisation, entity, supplier and purchase-request information your team enters, including attached documents; and records of actions taken in the app (the audit trail).</p>
      <h2 style={h}>How we use it</h2>
      <p>To run the service for your organisation, send notifications and billing messages, keep the service secure, and meet legal obligations. We do not sell your data.</p>
      <h2 style={h}>Who can see it</h2>
      <p>Only people in your organisation, according to the roles your Admin assigns. ProcureIQ staff access data only when needed to operate or support the service.</p>
      <h2 style={h}>Security</h2>
      <p>Data is stored in a managed database with row-level security, documents are kept private, and sign-in is protected by two-step verification.</p>
      <h2 style={h}>Your choices</h2>
      <p>Your Admin can correct or remove users and data. To ask about your data, use the contact details given in the app.</p>
      <p style={{ marginTop: 28, color: '#6b7280', fontSize: 13 }}>This is a plain-language policy and is to be reviewed by legal counsel before commercial launch.</p>
    </LegalPage>
  )
}
