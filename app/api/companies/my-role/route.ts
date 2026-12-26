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
    // Platform owner flag, and whether this user's client account is suspended/closed (owners are never blocked)
    const { data: own } = await service.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle()
    let suspended = false
    let suspendedReason = ''
    if (!own && companyId) {
      const { data: link } = await service.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
      if (link) {
        const { data: cl } = await service.from('clients').select('status, suspended_reason').eq('id', link.client_id).maybeSingle()
        suspended = !!cl && ['suspended', 'closed'].includes(cl.status)
        suspendedReason = (suspended && cl?.suspended_reason) || ''
      }
    }
    let mfaRequired = false
    if (companyId) {
      const { data: l2 } = await service.from('client_companies').select('client_id').eq('company_id', companyId).maybeSingle()
      if (l2) { const { data: c2 } = await service.from('clients').select('require_2fa').eq('id', l2.client_id).maybeSingle(); mfaRequired = !!c2?.require_2fa }
    }
    const { data: sup } = suspended ? await service.from('platform_settings').select('value').eq('key', 'support_email').maybeSingle() : { data: null as any }
    const enrolled = (user.factors || []).some((f: any) => f.status === 'verified')
    return NextResponse.json({ roles, role: roles[0] || '', ov, owner: !!own, suspended, suspended_reason: suspendedReason, support_email: sup?.value || '', mfa: { required: mfaRequired, enrolled } })
  } catch {
    return NextResponse.json({ roles: [], role: '' })
  }
}
