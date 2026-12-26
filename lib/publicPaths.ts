// Pages shown without the app menu or role checks (public site, sign-up and legal pages).
export const isBarePath = (p: string) => p === '/' || ['/auth', '/signup', '/onboarding', '/terms', '/privacy'].some(x => p === x || p.startsWith(x + '/'))
