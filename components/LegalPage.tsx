export default function LegalPage({ title, version, children }: { title: string; version?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', minHeight: '100vh', fontFamily: 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif', color: '#1f1535' }}>
      <style>{`.main-content{margin-left:0 !important;background:#fff !important}`}</style>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '40px 24px 80px', lineHeight: 1.7, fontSize: 15 }}>
        <a href="/" style={{ color: '#6d3fe0', fontWeight: 600, fontSize: 14 }}>← ProcureIQ</a>
        <h1 style={{ fontSize: 30, margin: '14px 0 4px' }}>{title}</h1>
        <p style={{ color: '#6b7280', fontSize: 13, margin: '0 0 22px' }}>Version {version || '2026-12-26'}</p>
        {children}
      </div>
    </div>
  )
}
