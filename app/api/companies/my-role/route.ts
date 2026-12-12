import { NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { normaliseRoles } from '@/lib/access'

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
    return NextResponse.json({ roles, role: roles[0] || '' })
  } catch {
    return NextResponse.json({ roles: [], role: '' })
  }
}
