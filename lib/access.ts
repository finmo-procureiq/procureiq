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

export function canAccess(path: string, roles: string[]): boolean {
  const keys = Object.keys(ROUTE_ACCESS).filter(k => path === k || path.startsWith(k + '/'))
  if (keys.length === 0) return true // unlisted pages (e.g. /, /auth) stay open
  const key = keys.sort((a, b) => b.length - a.length)[0]
  return ROUTE_ACCESS[key].some(r => roles.includes(r))
}
