import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'
import { generateMonthlyInvoices } from '@/lib/billing'

export const dynamic = 'force-dynamic'

// Called on the 1st of every month by GitHub Actions with  Authorization: Bearer <CRON_SECRET>.
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  const got = Buffer.from(request.headers.get('authorization') || ''), want = Buffer.from(`Bearer ${secret}`)
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  return NextResponse.json(await generateMonthlyInvoices(createServiceClient()))
}
