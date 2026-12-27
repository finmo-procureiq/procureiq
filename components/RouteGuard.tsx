'use client'
import { isBarePath } from '@/lib/publicPaths'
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
  const [hold, setHold] = useState<{ reason: string; support: string }>({ reason: '', support: '' })
  const [mfaGate, setMfaGate] = useState(false)

  useEffect(() => {
    if (isBarePath(pathname)) return
    const id = localStorage.getItem('activeCompanyId') || ''
    fetch('/api/companies/my-role?companyId=' + id)
      .then(r => r.json()).then(d => { setOv(d?.ov || {}); setSuspended(!!d?.suspended); setHold({ reason: d?.suspended_reason || '', support: d?.support_email || '' }); setMfaGate(!!d?.mfa?.required && !d?.mfa?.enrolled); setRoles(Array.isArray(d?.roles) ? d.roles : []) })
      .catch(() => setRoles([]))
  }, [pathname])

  if (isBarePath(pathname)) return <>{children}</>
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
    const isAdmin = (roles || []).includes('ADMIN')
    if (isAdmin && (pathname.startsWith('/billing') || pathname.startsWith('/invoice') || pathname.startsWith('/account/close'))) return <>{children}</>
    const msg = hold.reason === 'closed' ? 'This account has been closed. Admins can still download all the data from Account & data until it is deleted.'
      : hold.reason === 'overdue'
      ? 'Your account is paused because an invoice was not paid by its due date. It reopens automatically as soon as the payment is confirmed.'
      : hold.reason === 'trial_ended' ? 'Your free trial has ended. Choose a plan from Billing to continue.'
      : 'Access to ProcureIQ for your organisation is currently paused.'
    return (
      <div style={{ padding:'60px 32px', maxWidth:560 }}>
        <h2 style={{ margin:'0 0 8px', color:'#3C2B5A' }}>Account on hold</h2>
        <p style={{ color:'#6b7280', fontSize:14, lineHeight:1.6 }}>{msg}</p>
        {isAdmin
          ? <button onClick={() => router.push(hold.reason === 'closed' ? '/account/close' : '/billing')} style={{ marginTop:8, padding:'9px 16px', background:'#7c3aed', color:'#fff', border:'none', borderRadius:8, cursor:'pointer', fontWeight:600 }}>{hold.reason === 'closed' ? 'Download your data' : 'View invoice and how to pay'}</button>
          : <p style={{ color:'#6b7280', fontSize:14 }}>Please ask your organisation&apos;s Admin to settle the invoice.</p>}
        {hold.support && <p style={{ color:'#6b7280', fontSize:13, marginTop:14 }}>Already paid, or want to tell us something? Email <a href={'mailto:' + hold.support} style={{ color:'#7c3aed' }}>{hold.support}</a>.</p>}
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
