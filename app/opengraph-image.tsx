import { ImageResponse } from 'next/og'

export const alt = 'ProcureIQ | Procurement approvals, without the chasing'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 90px', background: 'linear-gradient(135deg,#2d1f47 0%,#3C2B5A 50%,#5b3fa0 100%)', color: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ width: 120, height: 120, borderRadius: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#2d1f47,#9B72F5)', fontSize: 84, fontWeight: 800, border: '3px solid rgba(255,255,255,.25)' }}>P</div>
          <div style={{ display: 'flex', marginLeft: 28, fontSize: 84, fontWeight: 800, letterSpacing: -3 }}>Procure<span style={{ color: '#c6a9ff' }}>IQ</span></div>
        </div>
        <div style={{ display: 'flex', marginTop: 44, fontSize: 56, fontWeight: 700, lineHeight: 1.15, maxWidth: 940 }}>Procurement approvals, without the chasing.</div>
        <div style={{ display: 'flex', marginTop: 22, fontSize: 28, opacity: 0.75 }}>Multi-entity requests · maker-checker approvals · payables · accounting integration</div>
      </div>
    ),
    { ...size }
  )
}
