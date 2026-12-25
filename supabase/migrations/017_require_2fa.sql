-- 017: per-client switch to require two-step verification for every user of that client.
alter table public.clients add column if not exists require_2fa boolean not null default false;
