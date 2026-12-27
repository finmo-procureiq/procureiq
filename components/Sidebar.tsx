'use client'
import { isBarePath } from '@/lib/publicPaths'
import Logo from '@/components/Logo'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/browser'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import GlobalSearch from './GlobalSearch'
import NotificationBell from './NotificationBell'
import { canAccess } from '@/lib/access'

export default function Sidebar() {
  const [companies, setCompanies] = useState<any[]>([])
  const [activeCompany, setActiveCompany] = useState<any>(null)
  const [userProfile, setUserProfile] = useState<any>(null)
  const [userRoles, setUserRoles] = useState<string[]>([])
  const [rolesLoaded, setRolesLoaded] = useState(false)
  const [ov, setOv] = useState<Record<string, boolean>>({})
  const [mfaGate, setMfaGate] = useState(false)
  const [isOwner, setIsOwner] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  const supabase = createClient()

  useEffect(() => { init() }, [])
  // After sign-in / 2-step setup the sidebar can still hold its pre-verification (locked or empty) state.
  // Re-check on page changes until roles have loaded for a verified session.
  useEffect(() => { if (!rolesLoaded || mfaGate || userRoles.length === 0) init() }, [pathname])
  // Re-load as soon as the sign-in / 2-step state changes (e.g. right after entering or setting up the 2-step code on the same page).
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((ev: string) => {
      if (ev === 'SIGNED_IN' || ev === 'TOKEN_REFRESHED' || ev === 'USER_UPDATED' || (ev as string) === 'MFA_CHALLENGE_VERIFIED') setTimeout(() => { init() }, 0)
    })
    return () => subscription.unsubscribe()
  }, [])

  async function init() {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: profile } = await supabase
        .from('user_profiles').select('full_name, email').eq('id', user.id).single()
      setUserProfile(profile)
      // Fetch companies via API (bypasses RLS on companies table)
      // Fetch companies via API (bypasses RLS) and memberships separately
      const cosRes = await fetch('/api/companies').then(r => r.json())
      const uniqueCos = Array.isArray(cosRes) ? cosRes : []
      if (uniqueCos.length) {
        setCompanies(uniqueCos)
        const saved = localStorage.getItem('activeCompanyId')
        const active = uniqueCos.find((c: any) => c.id === saved) || uniqueCos[0]
        setActiveCompany(active)
        if (!saved && active) localStorage.setItem('activeCompanyId', active.id)
      }
      // Roles for the ACTIVE company (company_members.roles)
      const activeId = localStorage.getItem('activeCompanyId') || ''
      const roleRes = await fetch('/api/companies/my-role?companyId=' + activeId)
        .then(r => r.json()).catch(() => ({}))
      setOv(roleRes?.ov || {}); const gated = !!roleRes?.mfa?.required && !roleRes?.mfa?.enrolled; setMfaGate(gated); setIsOwner(!!roleRes?.owner && !gated)
      setUserRoles(Array.isArray(roleRes?.roles) ? roleRes.roles : [])
      setRolesLoaded(true)
    } catch(e) { console.error(e) }
  }

  function switchCompany(companyId: string) {
    const company = companies.find(c => c.id === companyId)
    if (company) {
      setActiveCompany(company)
      localStorage.setItem('activeCompanyId', companyId)
      window.location.reload()
    }
  }

  async function signOut() {
    await supabase.auth.signOut()
    window.location.href = '/auth/login'
  }

  if (isBarePath(pathname || '')) return null

  // Show a link only if the user's roles allow that screen.
  // Until roles load, show nothing sensitive (avoids a flash of admin links).
  const can = (href: string) => rolesLoaded && !mfaGate && canAccess(href, userRoles, ov)
  const any = (...hrefs: string[]) => hrefs.some(can)

  return (
    <>
      {/* Mobile hamburger button */}
      <button
        className="mobile-menu-btn"
        onClick={() => setMobileOpen(o => !o)}
        style={{
          position:'fixed', top:14, left:14, zIndex:200,
          background:'#3C2B5A', border:'none', borderRadius:'8px',
          padding:'8px 10px', cursor:'pointer', color:'#fff', fontSize:'18px',
          boxShadow:'0 2px 8px rgba(60,43,90,0.4)'
        }}>
        {mobileOpen ? '✕' : '☰'}
      </button>

      {/* Overlay on mobile */}
      {mobileOpen && (
        <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />
      )}

    <aside
      className={mobileOpen ? 'sidebar-mobile-open' : 'sidebar-mobile-hidden'}
      style={{
        width:'230px', flexShrink:0, position:'fixed', top:0, left:0, bottom:0,
        display:'flex', flexDirection:'column', zIndex:100,
        background:'linear-gradient(180deg, #3C2B5A 0%, #4A3F6B 100%)',
        boxShadow:'4px 0 20px rgba(60,43,90,0.3)',
        transition:'transform 0.25s ease',
      }}>
      <div style={{ padding:'20px 20px 16px', borderBottom:'1px solid rgba(255,255,255,0.1)' }}>
        <Logo size={34} dark tagline />
      </div>


      {/* Global search + bell */}
      <div style={{ padding:'8px 12px', borderBottom:'1px solid rgba(255,255,255,0.08)', display:'flex', alignItems:'center', gap:'4px' }}>
        <div style={{ flex:1, minWidth:0, overflow:'hidden' }}><GlobalSearch /></div>
        <NotificationBell />
        <Link href="/account/security" title="Security (2-step)" aria-label="Security (2-step)" style={{ fontSize:'16px', textDecoration:'none', padding:'4px 3px', lineHeight:1, flexShrink:0 }}>🔒</Link>
        {can('/billing') && <Link href="/account/close" title="Account & data" aria-label="Account & data" style={{ fontSize:'16px', textDecoration:'none', padding:'4px 3px', lineHeight:1, flexShrink:0 }}>📦</Link>}
      </div>

      <nav style={{ flex:1, padding:'8px 0', overflowY:'auto' }}>
        {can('/dashboard') && <NavLink href="/dashboard" label="Dashboard" pathname={pathname} />}

        {any('/suppliers','/requests','/approvals','/rejections') && <SectionLabel label="PROCUREMENT" />}
        {can('/suppliers') && <NavLink href="/suppliers" label="Suppliers" pathname={pathname} />}
        {can('/requests') && <NavLink href="/requests" label="My Requests" pathname={pathname} />}
        {can('/approvals') && <NavLink href="/approvals" label="Approvals" pathname={pathname} />}
        {can('/rejections') && <NavLink href="/rejections" label="Rejections" pathname={pathname} />}

        {any('/payments','/ap-aging','/reports','/analytics') && <SectionLabel label="FINANCE" />}
        {can('/payments') && <NavLink href="/payments" label="Payments" pathname={pathname} />}
        {can('/ap-aging') && <NavLink href="/ap-aging" label="AP Aging" pathname={pathname} />}
        {can('/reports') && <NavLink href="/reports" label="Reports" pathname={pathname} />}
        {can('/analytics') && <NavLink href="/analytics" label="Analytics" pathname={pathname} />}

        {can('/audit') && <SectionLabel label="COMPLIANCE" />}
        {can('/audit') && <NavLink href="/audit" label="Audit Trail" pathname={pathname} />}

        {isOwner && <SectionLabel label="PLATFORM OWNER" />}
        {isOwner && <NavLink href="/owner" label="Clients & Billing" pathname={pathname} />}

        {can('/admin') && <SectionLabel label="ADMIN" />}
        {can('/admin') && <NavLink href="/admin/users" label="Users & Roles" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/matrix" label="Approval Matrix" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/entities" label="Manage Entities" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/departments" label="Manage Departments" pathname={pathname} />}
        {can('/billing') && <NavLink href="/billing" label="Billing" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/access" label="Access & Permissions" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/delegation" label="Approver Delegation" pathname={pathname} />}
      </nav>

      <div style={{ padding:'14px 20px', borderTop:'1px solid rgba(255,255,255,0.08)', background:'rgba(0,0,0,0.1)' }}>
        {userProfile && (
          <div style={{ marginBottom:'10px' }}>
            <div style={{ fontSize:'13px', fontWeight:'600', color:'#fff', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{userProfile.full_name}</div>
            <div style={{ fontSize:'11px', color:'rgba(196,176,240,0.6)', marginTop:'1px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{userProfile.email}</div>
          </div>
        )}
        <button onClick={signOut}
          style={{ background:'rgba(155,114,245,0.15)', border:'1px solid rgba(155,114,245,0.3)', color:'rgba(255,255,255,0.6)', fontSize:'12px', cursor:'pointer', padding:'6px 12px', borderRadius:'6px', width:'100%', textAlign:'left' }}>
          Sign out
        </button>
      </div>
    </aside>
    {can('/assistant') && pathname !== '/assistant' && (
      <Link href="/assistant" className="ask-ai-fab" title="Ask ProcureIQ (AI)">✨ Ask AI</Link>
    )}
    </>
  )
}

function NavLink({ href, label, pathname }: { href: string, label: string, pathname: string | null }) {
  const active = pathname === href
  return (
    <Link href={href} style={{
      display:'flex', alignItems:'center', padding:'9px 20px',
      fontSize:'13px', fontWeight: active ? '600' : '400',
      color: active ? '#fff' : 'rgba(255,255,255,0.6)',
      textDecoration:'none',
      borderLeft: active ? '3px solid #9B72F5' : '3px solid transparent',
      background: active ? 'rgba(155,114,245,0.15)' : 'transparent',
    }}>
      {label}
    </Link>
  )
}

function SectionLabel({ label }: { label: string }) {
  return (
    <div style={{ padding:'16px 20px 5px', fontSize:'9px', letterSpacing:'1.2px', textTransform:'uppercase', color:'rgba(196,176,240,0.5)', fontWeight:'600' }}>
      {label}
    </div>
  )
}