import type { MetadataRoute } from 'next'
export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://procureiq-gdja.onrender.com'
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/auth/', '/dashboard', '/admin', '/requests', '/approvals', '/payments', '/suppliers'] }], sitemap: `${base}/sitemap.xml` }
}
