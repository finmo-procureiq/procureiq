import { NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles, ROUTE_ACCESS } from '@/lib/access'

// Returns the current user's roles (text[]) for the given company.
// GET /api/companies/my-role?companyId=<uuid>
export async function GET(req: Request) {
  try {
    const supabase = createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ roles: [], role: '' })

    const companyId = new URL(req.url).searchParams.get('companyId')
    const service = createServiceClient()
    let q = service.from('company_members')
      .select('company_id, roles')
      .eq('user_id', user.id)
      .eq('is_active', true)
    if (companyId) q = q.eq('company_id', companyId)

    const { data } = await q
    // Selected company -> its roles. No/unknown company -> union across memberships.
    const roles = normaliseRoles((data || []).flatMap((m: any) => m.roles || []))
    // Admin-edited screen access for this user (user-level beats role-level beats the built-in default)
    const ov: Record<string, boolean> = {}
    try {
      const { data: rows } = await service.from('access_overrides').select('scope, subject, route, allowed')
        .or(`and(scope.eq.user,subject.eq.${user.id}),and(scope.eq.role,subject.in.(${roles.join(',')}))`)
      const routes = Array.from(new Set((rows || []).map((r: any) => r.route))).filter(r => r !== '/admin')
      for (const route of routes) {
        const u = (rows || []).find((r: any) => r.scope === 'user' && r.route === route)
        if (u) { ov[route] = u.allowed; continue }
        ov[route] = roles.some(role => {
          const rr = (rows || []).find((r: any) => r.scope === 'role' && r.subject === role && r.route === route)
          return rr ? rr.allowed : (ROUTE_ACCESS[route] || []).includes(role)
        })
      }
    } catch {}
    return NextResponse.json({ roles, role: roles[0] || '', ov })
  } catch {
    return NextResponse.json({ roles: [], role: '' })
  }
}
