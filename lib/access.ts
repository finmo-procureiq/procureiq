// Single source of truth for which role can see which screen.
// Role codes match company_members.roles (text[]): MAKER, L1, L2, L3, FINANCE, ADMIN.
// To change who sees a screen, edit ONLY this file.

export const ALL = ['MAKER', 'L1', 'L2', 'L3', 'FINANCE', 'ADMIN'] as const
const APPROVERS = ['L1', 'L2', 'L3', 'FINANCE', 'ADMIN']

// Longest matching prefix wins. Roles listed = allowed to open that screen.
export const ROUTE_ACCESS: Record<string, readonly string[]> = {
  '/dashboard':         ALL,
  '/suppliers':         ALL,
  '/requests':          ['MAKER', 'ADMIN'],
  '/approvals':         APPROVERS,
  '/assistant':         ['L1', 'L2', 'L3', 'FINANCE', 'ADMIN'],
  '/rejections':        ALL,
  '/payments':          ['FINANCE', 'ADMIN'],
  '/ap-aging':          ['FINANCE', 'ADMIN', 'L3'],
  '/reports':           APPROVERS,
  '/analytics':         APPROVERS,
  '/audit':             ['FINANCE', 'ADMIN'],
  '/billing':           ['ADMIN'],
  '/invoice':           ['ADMIN'],
  '/admin':             ['ADMIN'],
}

// Normalise legacy codes (SUPER_ADMIN, L1_CHECKER...) to the current ones.
export function normaliseRoles(roles: string[]): string[] {
  return Array.from(new Set(roles.map(r => {
    const u = r.toUpperCase()
    if (u === 'SUPER_ADMIN') return 'ADMIN'
    return u.replace('_CHECKER', '')
  })))
}

// Screens an admin may switch per role or per person (Admin screens stay Admin-only, always).
export const SCREENS: { route: string; label: string }[] = [
  { route: '/dashboard', label: 'Dashboard' },
  { route: '/suppliers', label: 'Suppliers' },
  { route: '/requests', label: 'My Requests' },
  { route: '/approvals', label: 'Approvals' },
  { route: '/assistant', label: 'Ask AI' },
  { route: '/rejections', label: 'Rejections' },
  { route: '/payments', label: 'Payments' },
  { route: '/ap-aging', label: 'AP Aging' },
  { route: '/reports', label: 'Reports' },
  { route: '/analytics', label: 'Analytics' },
  { route: '/audit', label: 'Audit Trail' },
]
export const ROLE_LIST = ['MAKER', 'L1', 'L2', 'L3', 'FINANCE', 'ADMIN'] as const

// ov = this user's effective admin overrides, { '/payments': true, ... } (computed on the server)
export function canAccess(path: string, roles: string[], ov?: Record<string, boolean>): boolean {
  const keys = Object.keys(ROUTE_ACCESS).filter(k => path === k || path.startsWith(k + '/'))
  if (keys.length === 0) return true // unlisted pages (e.g. /, /auth) stay open
  const key = keys.sort((a, b) => b.length - a.length)[0]
  if (key !== '/admin' && ov && typeof ov[key] === 'boolean') return ov[key]
  return ROUTE_ACCESS[key].some(r => roles.includes(r))
}
