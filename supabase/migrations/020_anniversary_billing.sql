-- 020: anniversary billing in advance. Each subscription invoice records the period it covers.
alter table public.client_invoices add column if not exists period_start date;
alter table public.client_invoices add column if not exists period_end date;
