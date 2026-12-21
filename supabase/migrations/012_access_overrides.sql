-- 012: admin-editable screen access, on top of the built-in defaults in lib/access.ts.
-- scope 'role' -> subject is a role code (MAKER, L1, ...); scope 'user' -> subject is a user id.
-- Server/service-role only (no client access).
create table if not exists public.access_overrides (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('role','user')),
  subject text not null,
  route text not null,
  allowed boolean not null,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (scope, subject, route)
);
alter table public.access_overrides enable row level security;
revoke all on public.access_overrides from anon, authenticated;
