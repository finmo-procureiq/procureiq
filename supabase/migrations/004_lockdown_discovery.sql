-- 004 (READ-ONLY): shows which tables in this Supabase project are open to the public API.
-- Changes nothing. Run it, look at the result, and send it back before running 005.
--
-- ProcureIQ and Finio share this database. Finio connects with a direct database login
-- (the Session-pooler `postgres.<ref>` user), which is NOT affected by row-level security,
-- so closing the public API door does not change how Finio works.

WITH procureiq_tables(t) AS (
  SELECT unnest(ARRAY[
    'approval_matrix','approval_requests','approval_steps','approver_delegations','audit_log','budgets',
    'companies','company_members','departments','email_queue','notification_reads','notifications',
    'payments','po_comments','po_fx_rates','purchase_orders','suppliers','user_profiles'
  ])
), t AS (
  SELECT c.relname AS table_name,
         c.relrowsecurity AS rls_on,
         (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies,
         c.reltuples::bigint AS approx_rows,
         (c.relname IN (SELECT t FROM procureiq_tables)) AS used_by_procureiq
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
)
SELECT table_name, rls_on, policies, approx_rows, used_by_procureiq,
  CASE
    WHEN rls_on AND policies > 0 THEN 'OK - protected by policies'
    WHEN rls_on AND policies = 0 THEN 'OK - closed to public API (no policies)'
    WHEN NOT rls_on AND NOT used_by_procureiq THEN 'OPEN - safe to lock (Finio/other, not used by ProcureIQ)'
    ELSE 'OPEN - used by ProcureIQ: needs proper policies, do NOT just switch on'
  END AS status
FROM t
ORDER BY (CASE WHEN rls_on THEN 1 ELSE 0 END), used_by_procureiq, table_name;
