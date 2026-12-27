-- 023: close a cross-client hole found in testing. fn_is_super_admin() returned true for ANY Admin of ANY client, and six
-- policies (companies, approval_matrix, budgets and others) treat "super admin" as "all tenants". So an Admin of one client could
-- read (and change) another client's entity records straight from the browser. It now means a platform owner only.
-- Admins keep full control of their OWN entities through fn_is_company_admin / fn_has_permission.
-- ROLLBACK (restores the hole): create or replace function public.fn_is_super_admin() returns boolean language sql stable security definer as
--   $$ select exists (select 1 from company_members where user_id = auth.uid() and is_active = true and 'ADMIN' = any(roles)); $$;
create or replace function public.fn_is_super_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_owners where user_id = auth.uid());
$$;
drop policy if exists admin_update_own_company on public.companies;
create policy admin_update_own_company on public.companies for update using (public.fn_is_company_admin(id)) with check (public.fn_is_company_admin(id));
