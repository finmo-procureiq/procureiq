'use client'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { canAccess } from '@/lib/access'

// Blocks direct-URL access to screens the user's roles don't allow.
// (UI layer only — database RLS remains the real security boundary.)
export default function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ''
  const router = useRouter()
  const [roles, setRoles] = useState<string[] | null>(null)
  const [ov, setOv] = useState<Record<string, boolean>>({})
  const [suspended, setSuspended] = useState(false)
  const [mfaGate, setMfaGate] = useState(false)

  useEffect(() => {
    if (pathname === '/' || pathname.startsWith('/auth')) return
    const id = localStorage.getItem('activeCompanyId') || ''
    fetch('/api/companies/my-role?companyId=' + id)
      .then(r => r.json()).then(d => { setOv(d?.ov || {}); setSuspended(!!d?.suspended); setMfaGate(!!d?.mfa?.required && !d?.mfa?.enrolled); setRoles(Array.isArray(d?.roles) ? d.roles : []) })
      .catch(() => setRoles([]))
  }, [pathname])

  if (pathname === '/' || pathname.startsWith('/auth')) return <>{children}</>
  if (roles === null) return null // wait for roles, don't flash the screen

  if (mfaGate && !pathname.startsWith('/account/security')) {
    return (
      <div style={{ padding:'60px 32px', maxWidth:520 }}>
        <h2 style={{ margin:'0 0 8px', color:'#3C2B5A' }}>Set up two-step verification</h2>
        <p style={{ color:'#6b7280', fontSize:14, lineHeight:1.5 }}>Your organisation requires two-step verification. It takes about a minute with an authenticator app on your phone.</p>
        <button onClick={() => router.push('/account/security')} style={{ marginTop:12, padding:'8px 16px', background:'#7c3aed', color:'#fff', border:'none', borderRadius:8, cursor:'pointer' }}>Set it up now</button>
      </div>
    )
  }
  if (suspended) {
    return (
      <div style={{ padding:'60px 32px', maxWidth:520 }}>
        <h2 style={{ margin:'0 0 8px', color:'#3C2B5A' }}>Account on hold</h2>
        <p style={{ color:'#6b7280', fontSize:14, lineHeight:1.5 }}>Access to ProcureIQ for your organisation is currently paused. Please contact your account administrator or the ProcureIQ team.</p>
      </div>
    )
  }
  if (!canAccess(pathname, roles, ov)) {
    return (
      <div style={{ padding:'60px 32px', maxWidth:520 }}>
        <h2 style={{ margin:'0 0 8px', color:'#3C2B5A' }}>No access to this screen</h2>
        <p style={{ color:'#6b7280', fontSize:14, lineHeight:1.5 }}>
          Your role ({roles.join(', ') || 'none'}) doesn&apos;t include this page. Ask an admin if you need it.
        </p>
        <button onClick={() => router.push('/dashboard')}
          style={{ marginTop:12, padding:'8px 16px', background:'#9B72F5', color:'#fff', border:'none', borderRadius:8, cursor:'pointer' }}>
          Back to Dashboard
        </button>
      </div>
    )
  }
  return <>{children}</>
}
