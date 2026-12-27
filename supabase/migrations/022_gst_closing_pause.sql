-- 022: GST-ready invoices, account closing, and the paused-account rule enforced by the database.
alter table public.clients add column if not exists bill_name text, add column if not exists bill_address text,
  add column if not exists bill_gstin text, add column if not exists bill_state_code text,
  add column if not exists closed_at timestamptz, add column if not exists purge_after date, add column if not exists purged_at timestamptz;
alter table public.client_invoices add column if not exists subtotal numeric, add column if not exists tax_rate numeric not null default 0,
  add column if not exists tax_amount numeric not null default 0, add column if not exists tax_label text,
  add column if not exists seller_key text, add column if not exists tax_split jsonb;

-- Paused / closed organisations: business data is refused at the database, not only on the screens.
create or replace function public.fn_org_open() returns boolean language sql stable security definer set search_path = public, auth as $$
  select case
    when exists (select 1 from public.platform_owners where user_id = auth.uid()) then true
    when not exists (select 1 from public.company_members m where m.user_id = auth.uid() and m.is_active) then true
    else exists (select 1 from public.company_members m
                 left join public.client_companies cc on cc.company_id = m.company_id
                 left join public.clients c on c.id = cc.client_id
                 where m.user_id = auth.uid() and m.is_active and (c.id is null or c.status not in ('suspended','closed')))
  end
$$;
do $$ declare t text; begin
  foreach t in array array['approval_matrix','approval_requests','approval_steps','departments','erp_connections','payments','purchase_orders','suppliers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists pause_gate on public.%I', t);
      execute format('create policy pause_gate on public.%I as restrictive to authenticated using ((select public.fn_org_open()))', t);
    end if;
  end loop;
end $$;
-- ROLLBACK: drop policy pause_gate on each table above; drop function public.fn_org_open();
