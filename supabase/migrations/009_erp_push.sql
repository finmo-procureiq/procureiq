-- 009: track pushing approved requests to an external ERP (Xero first).
-- Additive only: new nullable columns on ProcureIQ's own purchase_orders table. Nothing in Finio is touched.
alter table public.purchase_orders
  add column if not exists erp_provider   text,
  add column if not exists erp_bill_id    text,
  add column if not exists erp_status     text,   -- 'pushed' | 'failed'
  add column if not exists erp_error      text,
  add column if not exists erp_pushed_at  timestamptz;
