-- 011: enquiries submitted from the public home page (server/service-role only).
create table if not exists public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  message text not null,
  ip text,
  emailed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.contact_enquiries enable row level security;
revoke all on public.contact_enquiries from anon, authenticated;
