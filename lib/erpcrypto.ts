// AES-256-GCM for ERP tokens. Key is derived from the server-only service role key (no extra secret to manage).
import crypto from 'crypto'
const key = () => crypto.createHash('sha256').update('procureiq-erp:' + (process.env.SUPABASE_SERVICE_ROLE_KEY || '')).digest()
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64')).join('.')
}
export function decrypt(blob: string): string {
  const [iv, tag, enc] = blob.split('.').map(s => Buffer.from(s, 'base64'))
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag)
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8')
}
export function signState(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', key()).update(body).digest('base64url')
  return `${body}.${sig}`
}
export function verifyState<T = any>(s: string): T | null {
  const [body, sig] = (s || '').split('.'); if (!body || !sig) return null
  const exp = crypto.createHmac('sha256', key()).update(body).digest('base64url')
  const a = Buffer.from(sig), b = Buffer.from(exp)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try { return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) } catch { return null }
}
