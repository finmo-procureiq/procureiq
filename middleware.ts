import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  // The old Render address sends visitors to the main domain so search engines see one site. API calls (cron, webhooks) are left alone.
  const host = (request.headers.get('host') || '').toLowerCase()
  if (host === 'procureiq-gdja.onrender.com' && (request.method === 'GET' || request.method === 'HEAD') && !request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.redirect('https://getnodiq.com' + request.nextUrl.pathname + request.nextUrl.search, 308)
  }
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const isAuthPage = request.nextUrl.pathname.startsWith('/auth')
  // Machine-to-machine cron endpoints authenticate with their own bearer secret.
  if (request.nextUrl.pathname.startsWith('/api/cron/')) return supabaseResponse

  const path = request.nextUrl.pathname
  // Public home page + contact form + SEO files are open to everyone; signed-in users on "/" go to their dashboard.
  if (path === '/' && user) { const u = request.nextUrl.clone(); u.pathname = '/dashboard'; return NextResponse.redirect(u) }
  if (path === '/' || path === '/api/contact' || path === '/sitemap.xml' || path === '/robots.txt' || path === '/signup' || path === '/terms' || path === '/privacy' || path === '/api/public/plans' || path === '/googlefbc30e899b7baaff.html') return supabaseResponse

  // Two-step sign-in: a user with a verified authenticator must finish the code step before using anything.
  const hasFactor = !!user && (user.factors || []).some((f: any) => f.status === 'verified')
  let needsMfa = false
  if (hasFactor) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    needsMfa = aal?.currentLevel !== 'aal2'
  }
  if (needsMfa) {
    if (path.startsWith('/auth/mfa') || path.startsWith('/auth/callback')) return supabaseResponse
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'mfa_required' }, { status: 401 })
    const m = request.nextUrl.clone(); m.pathname = '/auth/mfa'; m.search = ''; m.searchParams.set('next', path)
    return NextResponse.redirect(m)
  }
  if (user && path.startsWith('/auth/mfa') && !hasFactor) { const d = request.nextUrl.clone(); d.pathname = '/dashboard'; d.search = ''; return NextResponse.redirect(d) }

  // Organisation state (2-step requirement, paused account). Looked up with the service role and cached for 30 seconds.
  if (user && !isAuthPage) {
    const org = await orgState(user.id)
    // 1. Organisations that require 2-step verification: until the user has enrolled, only the set-up page works.
    if (!hasFactor && org.requires2fa) {
      const allowed = path.startsWith('/account/security') || path === '/api/security' || path === '/api/companies' || path === '/api/companies/my-role'
      if (!allowed) {
        if (path.startsWith('/api/')) return NextResponse.json({ error: 'mfa_setup_required' }, { status: 403 })
        const e = request.nextUrl.clone(); e.pathname = '/account/security'; e.search = ''
        return NextResponse.redirect(e)
      }
    }
    // 2. Paused (unpaid / trial ended / suspended) organisations: only the Billing screen and its data stay open.
    if (org.frozen) {
      const open = path.startsWith('/billing') || path === '/api/billing' || path.startsWith('/invoice') || path === '/api/invoice' || path.startsWith('/account/close') || path === '/api/account' || path === '/api/companies' || path === '/api/companies/my-role' || path.startsWith('/account/security') || path === '/api/security'
      if (!open) {
        if (path.startsWith('/api/')) return NextResponse.json({ error: 'account_paused' }, { status: 402 })
        const e = request.nextUrl.clone(); e.pathname = '/billing'; e.search = ''
        return NextResponse.redirect(e)
      }
    }
  }

  if (!user && !isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    url.searchParams.set('next', request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}

// What the user's organisation(s) require. A lookup that fails lets the request through: the screen-level gates still apply.
type OrgState = { requires2fa: boolean; frozen: boolean }
const orgCache = new Map<string, { at: number; v: OrgState }>()
async function orgState(userId: string): Promise<OrgState> {
  const hit = orgCache.get(userId)
  if (hit && Date.now() - hit.at < 30000) return hit.v
  const none: OrgState = { requires2fa: false, frozen: false }
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!base || !key) return none
  const h = { apikey: key, Authorization: 'Bearer ' + key }
  const get = async (q: string) => { const r = await fetch(base + '/rest/v1/' + q, { headers: h, cache: 'no-store' }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
  try {
    const mem = await get(`company_members?user_id=eq.${userId}&is_active=eq.true&select=company_id`)
    let v = none
    if (mem.length) {
      const ids = mem.map((m: any) => m.company_id).join(',')
      const links = await get(`client_companies?company_id=in.(${ids})&select=client_id`)
      if (links.length) {
        const cids = Array.from(new Set(links.map((l: any) => l.client_id))).join(',')
        const cls = await get(`clients?id=in.(${cids})&select=id,status,require_2fa`)
        const requires2fa = cls.some((c: any) => c.require_2fa)
        let frozen = cls.length > 0 && cls.every((c: any) => c.status === 'suspended' || c.status === 'closed')
        if (frozen) { const own = await get(`platform_owners?user_id=eq.${userId}&select=user_id`); if (own.length) frozen = false }
        v = { requires2fa, frozen }
      }
    }
    orgCache.set(userId, { at: Date.now(), v })
    return v
  } catch { return none }
}
