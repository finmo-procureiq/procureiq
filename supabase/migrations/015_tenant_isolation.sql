-- 015: close four wide-open row-level-security policies (they let any signed-in user read/modify other entities' data).
-- ROLLBACK (restores the old open behaviour): drop the new policies below, then
--   create policy read_audit on audit_log for select using (true);
--   create policy read_company_members on company_members for select using (true);
--   create policy admin_manage_members on company_members for all using (true) with check (true);
--   create policy allow_all_approval_requests on approval_requests for all using (true) with check (true);
create or replace function public.fn_is_company_admin(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.company_members m
    where m.user_id = auth.uid() and m.company_id = cid and m.is_active
      and exists (select 1 from unnest(m.roles) r where upper(r) in ('ADMIN','SUPER_ADMIN')));
$$;
drop policy if exists read_audit on public.audit_log;
create policy read_audit_own_entities on public.audit_log for select using (company_id = any (fn_my_company_ids()));
drop policy if exists read_company_members on public.company_members;
drop policy if exists admin_manage_members on public.company_members;
create policy read_members_own_entities on public.company_members for select using (user_id = auth.uid() or company_id = any (fn_my_company_ids()));
create policy admin_manage_members_own on public.company_members for all using (public.fn_is_company_admin(company_id)) with check (public.fn_is_company_admin(company_id));
drop policy if exists allow_all_approval_requests on public.approval_requests;
create policy approval_requests_own_entities on public.approval_requests for all
  using (entity_id = any (fn_my_company_ids()) or submitted_by = auth.uid() or approved_by = auth.uid())
  with check (entity_id = any (fn_my_company_ids()));
