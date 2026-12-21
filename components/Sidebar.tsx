'use client'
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
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  const supabase = createClient()

  useEffect(() => { init() }, [])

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

  if (pathname === '/' || pathname?.startsWith('/auth')) return null

  // Show a link only if the user's roles allow that screen.
  // Until roles load, show nothing sensitive (avoids a flash of admin links).
  const can = (href: string) => rolesLoaded && canAccess(href, userRoles)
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
        <div style={{ fontSize:'20px', fontWeight:'700', color:'#fff' }}>
          Procure<span style={{ color:'#C4B0F0' }}>IQ</span>
        </div>
        <div style={{ fontSize:'10px', color:'rgba(255,255,255,0.4)', textTransform:'uppercase', letterSpacing:'1.5px', marginTop:'3px' }}>Enterprise</div>
      </div>


      {/* Global search + bell */}
      <div style={{ padding:'8px 12px', borderBottom:'1px solid rgba(255,255,255,0.08)', display:'flex', alignItems:'center', gap:'4px' }}>
        <div style={{ flex:1 }}><GlobalSearch /></div>
        <NotificationBell />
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

        {can('/admin') && <SectionLabel label="ADMIN" />}
        {can('/admin') && <NavLink href="/admin/users" label="Users & Roles" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/matrix" label="Approval Matrix" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/entities" label="Manage Entities" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/departments" label="Manage Departments" pathname={pathname} />}
        {can('/admin') && <NavLink href="/admin/delegation" label="Approver Delegation" pathname={pathname} />}
      </nav>

      <div style={{ padding:'14px 20px', borderTop:'1px solid rgba(255,255,255,0.08)', background:'rgba(0,0,0,0.1)' }}>
        {userProfile && (
          <div style={{ marginBottom:'10px' }}>
            <div style={{ fontSize:'13px', fontWeight:'600', color:'#fff', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{userProfile.full_name}</div>
            <div style={{ fontSize:'11px', color:'rgba(196,176,240,0.6)', marginTop:'1px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{userProfile.email}</div>
            {userRoles.length > 0 && (
              <div style={{ marginTop:'4px', display:'flex', flexWrap:'wrap', gap:'4px' }}>
                {userRoles.map(r => (
                  <span key={r} style={{ fontSize:'10px', padding:'2px 8px', background:'rgba(155,114,245,0.2)', color:'#C4B0F0', borderRadius:'20px' }}>{r}</span>
                ))}
              </div>
            )}
          </div>
        )}
        <button onClick={signOut}
          style={{ background:'rgba(155,114,245,0.15)', border:'1px solid rgba(155,114,245,0.3)', color:'rgba(255,255,255,0.6)', fontSize:'12px', cursor:'pointer', padding:'6px 12px', borderRadius:'6px', width:'100%', textAlign:'left' }}>
          Sign out
        </button>
      </div>
    </aside>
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