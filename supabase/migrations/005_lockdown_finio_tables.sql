-- 005: close the public API on tables that ProcureIQ does NOT use (Finio and leftovers).
-- Run ONLY after reviewing the output of 004.
--
-- What it does : ALTER TABLE ... ENABLE ROW LEVEL SECURITY on tables that are currently open
--                and are not in ProcureIQ's list. No policies are added, so the public
--                (anon / logged-in API) can no longer read or write them.
-- What it does NOT do : touch any ProcureIQ table, change any data, or affect Finio's own
--                backend, which uses a direct database login that ignores RLS.
-- Undo (per table)   : ALTER TABLE public.<name> DISABLE ROW LEVEL SECURITY;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
      AND c.relname <> ALL (ARRAY[
        'approval_matrix','approval_requests','approval_steps','approver_delegations','audit_log','budgets',
        'companies','company_members','departments','email_queue','notification_reads','notifications',
        'payments','po_comments','po_fx_rates','purchase_orders','suppliers','user_profiles',
        'roles','user_sessions'   -- shared / unclear ownership: left alone on purpose
      ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.name);
    RAISE NOTICE 'Locked: %', r.name;
  END LOOP;
END $$;

-- ── OPTIONAL, later: make the attachments file bucket private ───────────────────────────
-- ProcureIQ now opens attachments through short-lived signed links, so the bucket no longer
-- needs to be public. Run this only AFTER the new version is deployed and you have confirmed
-- attachments still open. Until then, anyone with a file's link can read it.
--
-- CREATE POLICY "attachments_auth_read"   ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'attachments');
-- CREATE POLICY "attachments_auth_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'attachments');
-- UPDATE storage.buckets SET public = false WHERE id = 'attachments';
