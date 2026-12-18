-- 003: notification read-state in DB (syncs across devices) + FX rates for group-level AP aging.
-- Safe to re-run. Only creates NEW tables; does not touch any existing table (ProcureIQ or Finio).

-- 1) Notification read state (replaces per-browser localStorage)
CREATE TABLE IF NOT EXISTS notification_reads (
  user_id   UUID NOT NULL DEFAULT auth.uid(),
  audit_id  UUID NOT NULL,
  read_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, audit_id)
);
ALTER TABLE notification_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own_reads_select" ON notification_reads;
DROP POLICY IF EXISTS "own_reads_insert" ON notification_reads;
CREATE POLICY "own_reads_select" ON notification_reads FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "own_reads_insert" ON notification_reads FOR INSERT WITH CHECK (user_id = auth.uid());
REVOKE ALL ON notification_reads FROM anon;

-- 2) FX rates used to roll entity AP up into one reporting currency (named po_* to avoid
--    any clash with Finio's own fx_rates table).
CREATE TABLE IF NOT EXISTS po_fx_rates (
  currency            TEXT NOT NULL,            -- e.g. INR
  reporting_currency  TEXT NOT NULL,            -- e.g. SGD
  rate                NUMERIC(18,8) NOT NULL CHECK (rate > 0),   -- 1 currency = rate reporting_currency
  updated_by          UUID DEFAULT auth.uid(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (currency, reporting_currency)
);
ALTER TABLE po_fx_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "fx_read"  ON po_fx_rates;
DROP POLICY IF EXISTS "fx_write" ON po_fx_rates;
CREATE POLICY "fx_read" ON po_fx_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "fx_write" ON po_fx_rates FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = auth.uid() AND cm.is_active AND cm.roles && ARRAY['ADMIN','FINANCE']))
  WITH CHECK (EXISTS (SELECT 1 FROM company_members cm WHERE cm.user_id = auth.uid() AND cm.is_active AND cm.roles && ARRAY['ADMIN','FINANCE']));
REVOKE ALL ON po_fx_rates FROM anon;
