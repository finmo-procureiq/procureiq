-- 021: two-step verification enforced by the database itself, for ProcureIQ's business tables only.
-- A signed-in user who has an authenticator set up must have completed the code step (aal2) to read or change data.
-- A user in an organisation that requires 2-step verification, but has not set it up yet, is refused until they have.
-- Service-role code (server routes, cron) is not affected. user_profiles, platform tables and other apps' tables are not touched.
create or replace function public.fn_mfa_ok() returns boolean language sql stable security definer set search_path = public, auth as $$
  select case
    when coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' then true
    when exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') then false
    when exists (select 1 from public.company_members m join public.client_companies cc on cc.company_id = m.company_id
                 join public.clients c on c.id = cc.client_id where m.user_id = auth.uid() and m.is_active and c.require_2fa) then false
    else true end
$$;
do $$ declare t text; begin
  foreach t in array array['approval_matrix','approval_requests','approval_steps','companies','company_members','departments','erp_connections','notifications','payments','purchase_orders','suppliers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists mfa_gate on public.%I', t);
      execute format('create policy mfa_gate on public.%I as restrictive to authenticated using ((select public.fn_mfa_ok()))', t);
    end if;
  end loop;
  -- the audit trail: reads/changes need the code step; adding a row (e.g. the sign-in record) does not
  foreach t in array array['audit_log'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists mfa_gate_sel on public.%I', t);
      execute format('create policy mfa_gate_sel on public.%I as restrictive for select to authenticated using ((select public.fn_mfa_ok()))', t);
      execute format('drop policy if exists mfa_gate_upd on public.%I', t);
      execute format('create policy mfa_gate_upd on public.%I as restrictive for update to authenticated using ((select public.fn_mfa_ok()))', t);
      execute format('drop policy if exists mfa_gate_del on public.%I', t);
      execute format('create policy mfa_gate_del on public.%I as restrictive for delete to authenticated using ((select public.fn_mfa_ok()))', t);
    end if;
  end loop;
end $$;
-- ROLLBACK: drop policy mfa_gate on each table above; drop policy mfa_gate_sel/mfa_gate_upd/mfa_gate_del on audit_log; drop function public.fn_mfa_ok();
