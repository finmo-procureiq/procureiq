import { createServiceClient } from '@/lib/supabase/server'

// Company details shown on the legal pages. The owner fills these in (Clients & Billing > Legal details); nothing is hard-coded.
export const LEGAL_VERSION = '2026-12-26'
export const LEGAL_KEYS = ['legal_sg_entity', 'legal_in_entity', 'legal_dpo_email', 'legal_grievance_officer', 'legal_data_region'] as const
export type Legal = { sg: string; india: string; dpo: string; grievance: string; region: string }

export async function getLegal(): Promise<Legal> {
  try {
    const { data } = await createServiceClient().from('platform_settings').select('key, value').in('key', LEGAL_KEYS as unknown as string[])
    const g = (k: string) => (data || []).find((r: any) => r.key === k)?.value || ''
    return { sg: g('legal_sg_entity'), india: g('legal_in_entity'), dpo: g('legal_dpo_email'), grievance: g('legal_grievance_officer'), region: g('legal_data_region') }
  } catch { return { sg: '', india: '', dpo: '', grievance: '', region: '' } }
}
