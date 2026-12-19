-- 010: per-entity ERP (Xero) connection. Tokens are encrypted by the app; RLS is on with NO policies,
-- so only the server (service role) can read this table. Additive: a new table, nothing existing is changed.
create table if not exists public.erp_connections (
  company_id      uuid not null references public.companies(id) on delete cascade,
  provider        text not null default 'xero',
  tenant_id       text not null,
  tenant_name     text,
  refresh_token   text not null,   -- encrypted
  access_token    text,            -- encrypted
  expires_at      timestamptz,
  connected_by    uuid,
  updated_at      timestamptz not null default now(),
  primary key (company_id, provider)
);
alter table public.erp_connections enable row level security;
revoke all on public.erp_connections from anon, authenticated;
