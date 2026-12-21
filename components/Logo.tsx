// ProcureIQ logo: a bold "P" with an approval check badge. Original mark, safe to reuse anywhere.
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="ProcureIQ" style={{ display: 'block', flex: '0 0 auto' }}>
      <defs>
        <linearGradient id="pq-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2d1f47" /><stop offset="0.55" stopColor="#5b3fa0" /><stop offset="1" stopColor="#9B72F5" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#pq-g)" />
      <path d="M22 49V17h13a10 10 0 0 1 0 20H22" fill="none" stroke="#fff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="46" cy="46" r="10" fill="#c6a9ff" stroke="#3C2B5A" strokeWidth="2.5" />
      <path d="M41.5 46.2l3.4 3.4 6-6.8" fill="none" stroke="#2d1f47" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function Logo({ size = 32, dark = false, tagline = false }: { size?: number; dark?: boolean; tagline?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32) }}>
      <LogoMark size={size} />
      <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1 }}>
        <span style={{ fontSize: Math.round(size * 0.72), fontWeight: 800, letterSpacing: '-0.04em', color: dark ? '#fff' : '#3C2B5A' }}>
          Procure<span style={{ color: dark ? '#c6a9ff' : '#9B72F5' }}>IQ</span>
        </span>
        {tagline && <span style={{ fontSize: Math.max(9, Math.round(size * 0.27)), letterSpacing: '0.2em', textTransform: 'uppercase', opacity: 0.6, marginTop: 4, color: dark ? '#fff' : '#3C2B5A' }}>Enterprise</span>}
      </span>
    </span>
  )
}
