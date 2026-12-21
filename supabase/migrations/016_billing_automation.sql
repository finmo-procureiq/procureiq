-- 016: monthly billing, paid add-ons and plan-limit enforcement. Additive; only ProcureIQ's own new/billing tables and one trigger on company_members.
alter table public.plans add column if not exists extra_user_price numeric(14,2) not null default 0;
alter table public.plans add column if not exists extra_entity_price numeric(14,2) not null default 0;
alter table public.clients add column if not exists extra_users int not null default 0;
alter table public.clients add column if not exists extra_entities int not null default 0;
alter table public.client_invoices add column if not exists kind text not null default 'subscription';
alter table public.client_invoices add column if not exists addon_type text;
alter table public.client_invoices add column if not exists addon_qty int;

-- A signed-in user cannot add an extra ACTIVE user beyond the plan allowance (plan limit + paid extra seats).
-- Platform owners and server-side writes (no signed-in user) are not blocked here.
create or replace function public.fn_enforce_user_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid; mx int; extra int; used int;
begin
  if auth.uid() is null then return new; end if;
  if not coalesce(new.is_active, true) then return new; end if;
  if tg_op = 'UPDATE' and old.is_active and old.company_id = new.company_id then return new; end if;
  if exists (select 1 from platform_owners where user_id = auth.uid()) then return new; end if;
  if exists (select 1 from company_members m where m.user_id = new.user_id and m.company_id = new.company_id and m.is_active) then return new; end if;
  select cc.client_id into cid from client_companies cc where cc.company_id = new.company_id;
  if cid is null then return new; end if;
  select p.max_users, c.extra_users into mx, extra from clients c left join plans p on p.id = c.plan_id where c.id = cid;
  if mx is null then return new; end if;
  if exists (select 1 from company_members m join client_companies x on x.company_id = m.company_id
             where x.client_id = cid and m.user_id = new.user_id and m.is_active) then return new; end if;
  select count(distinct m.user_id) into used from company_members m join client_companies x on x.company_id = m.company_id where x.client_id = cid and m.is_active;
  if used + 1 > mx + coalesce(extra, 0) then
    raise exception 'PLAN_LIMIT_USERS: your plan allows % users and % are in use. Pay for an extra user from Billing first.', mx + coalesce(extra, 0), used;
  end if;
  return new;
end $$;
drop trigger if exists trg_enforce_user_limit on public.company_members;
create trigger trg_enforce_user_limit before insert or update of is_active on public.company_members
  for each row execute function public.fn_enforce_user_limit();

-- Illustrative add-on prices (INR per month); edit under Clients & Billing > Plans & pricing.
update public.plans set extra_user_price = 500, extra_entity_price = 2999 where name = 'Starter';
update public.plans set extra_user_price = 450, extra_entity_price = 2999 where name = 'Growth';
update public.plans set extra_user_price = 400, extra_entity_price = 2999 where name = 'Enterprise';
