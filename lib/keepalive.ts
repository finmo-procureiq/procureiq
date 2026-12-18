import { NextRequest } from 'next/server'

export function publicOrigin(request: NextRequest) {
  const fwdHost  = request.headers.get('x-forwarded-host') || request.headers.get('host')
  const fwdProto = request.headers.get('x-forwarded-proto') || 'https'
  return process.env.NEXT_PUBLIC_SITE_URL
    || (fwdHost && !fwdHost.startsWith('localhost') ? `${fwdProto}://${fwdHost}` : new URL(request.url).origin)
}

export const KEEPALIVE_CALLBACK_PATH = '/api/admin/google-keepalive/callback'
