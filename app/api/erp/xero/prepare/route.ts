import { NextRequest, NextResponse } from 'next/server'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { listAccounts, loadPoAttachments } from '@/lib/xero'

export const dynamic = 'force-dynamic'

// GET ?po_id=: everything the "Push to Xero" dialog needs: the entity's Xero chart of accounts + the documents attached in ProcureIQ
export async function GET(req: NextRequest) {
  const supabase = createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 })
  const poId = new URL(req.url).searchParams.get('po_id')
  if (!poId) return NextResponse.json({ error: 'po_id required' }, { status: 400 })
  const svc = createServiceClient()
  const { data: po } = await svc.from('purchase_orders').select('id, company_id').eq('id', poId).maybeSingle()
  if (!po) return NextResponse.json({ error: 'Request not found' }, { status: 404 })
  const { data: mem } = await svc.from('company_members').select('roles').eq('user_id', user.id).eq('company_id', po.company_id).eq('is_active', true).maybeSingle()
  if (!(mem?.roles || []).some((r: string) => ['FINANCE', 'ADMIN'].includes(r))) return NextResponse.json({ error: 'Only Finance or Admin' }, { status: 403 })
  const { data: conn } = await svc.from('erp_connections').select('tenant_name').eq('company_id', po.company_id).eq('provider', 'xero').maybeSingle()
  const { data: co } = await svc.from('companies').select('name').eq('id', po.company_id).maybeSingle()
  const target = { entity: co?.name || '', organisation: conn?.tenant_name || '' }
  const attachments = (await loadPoAttachments(svc, poId, false).catch(() => [])).map(a => ({ name: a.name, size: a.size }))
  try {
    const accounts = await listAccounts(svc, po.company_id)
    return NextResponse.json({ accounts, attachments, target })
  } catch (e: any) {
    const m = String(e?.message || e)
    const needsReconnect = /403|scope|forbidden|unauthori/i.test(m)
    return NextResponse.json({ accounts: [], attachments, target, error: needsReconnect ? 'Reconnect Xero for this entity (Admin → Entities → Reconnect) to load the chart of accounts.' : m.slice(0, 200) })
  }
}
