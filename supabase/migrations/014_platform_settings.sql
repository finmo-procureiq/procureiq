-- 014: owner-editable platform settings (bank details shown on client billing). Server/service-role only.
create table if not exists public.platform_settings (key text primary key, value text, updated_at timestamptz not null default now());
alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
