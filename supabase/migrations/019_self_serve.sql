-- 019: self-serve sign-up and billing lifecycle (7-day trial, auto-pause on overdue, owner exemption).
alter table public.clients add column if not exists trial_ends_on date;
alter table public.clients add column if not exists billing_exempt boolean not null default false;
alter table public.clients add column if not exists suspended_reason text;
alter table public.clients add column if not exists terms_accepted_at timestamptz;
alter table public.clients add column if not exists terms_accepted_by uuid;
alter table public.clients add column if not exists signup_source text;
alter table public.client_invoices add column if not exists last_reminded_on date;

-- Clients exempt from billing have no seat limit.
create or replace function public.fn_enforce_user_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid; mx int; extra int; used int; ex boolean;
begin
  if auth.uid() is null then return new; end if;
  if not coalesce(new.is_active, true) then return new; end if;
  if tg_op = 'UPDATE' and old.is_active and old.company_id = new.company_id then return new; end if;
  if exists (select 1 from platform_owners where user_id = auth.uid()) then return new; end if;
  if exists (select 1 from company_members m where m.user_id = new.user_id and m.company_id = new.company_id and m.is_active) then return new; end if;
  select cc.client_id into cid from client_companies cc where cc.company_id = new.company_id;
  if cid is null then return new; end if;
  select p.max_users, c.extra_users, c.billing_exempt into mx, extra, ex from clients c left join plans p on p.id = c.plan_id where c.id = cid;
  if ex or mx is null then return new; end if;
  if exists (select 1 from company_members m join client_companies x on x.company_id = m.company_id
             where x.client_id = cid and m.user_id = new.user_id and m.is_active) then return new; end if;
  select count(distinct m.user_id) into used from company_members m join client_companies x on x.company_id = m.company_id where x.client_id = cid and m.is_active;
  if used + 1 > mx + coalesce(extra, 0) then
    raise exception 'PLAN_LIMIT_USERS: your plan allows % users and % are in use. Pay for an extra user from Billing first.', mx + coalesce(extra, 0), used;
  end if;
  return new;
end $$;
