// Self-serve sign-up rules. Personal mailbox providers are not accepted: ProcureIQ is for companies.
export const PERSONAL_DOMAINS = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'yahoo.com.sg', 'yahoo.com.au', 'ymail.com', 'outlook.com', 'outlook.in', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'rediffmail.com', 'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'zoho.com', 'inbox.com', 'fastmail.com', 'tutanota.com', 'hey.com'])
export const emailDomain = (e: string) => String(e || '').toLowerCase().split('@')[1] || ''
export const isCompanyEmail = (e: string) => { const d = emailDomain(e); return !!d && !PERSONAL_DOMAINS.has(d) }
export const TRIAL_DAYS = 7
export const ENTITY_CURRENCIES = ['INR', 'SGD', 'AUD', 'USD', 'GBP', 'EUR', 'AED']
export const COUNTRIES: { name: string; currency: string }[] = [
  { name: 'India', currency: 'INR' }, { name: 'Singapore', currency: 'SGD' }, { name: 'Australia', currency: 'AUD' },
  { name: 'United States', currency: 'USD' }, { name: 'United Kingdom', currency: 'GBP' }, { name: 'United Arab Emirates', currency: 'AED' },
  { name: 'Other', currency: 'USD' },
]
// Billing is in INR for India and USD everywhere else.
export const billingCurrencyFor = (country: string) => country === 'India' ? 'INR' : 'USD'
