import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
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
  if (path === '/' || path === '/api/contact' || path === '/sitemap.xml' || path === '/robots.txt' || path === '/googlefbc30e899b7baaff.html') return supabaseResponse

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