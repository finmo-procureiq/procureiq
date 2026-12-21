import { createServerClient, createServiceClient } from '@/lib/supabase/server'

// Returns { user, svc } only for a registered platform owner (table platform_owners). Everyone else gets null.
export async function ownerCtx() {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const svc = createServiceClient()
  const { data } = await svc.from('platform_owners').select('user_id').eq('user_id', user.id).maybeSingle()
  return data ? { user, svc } : null
}
