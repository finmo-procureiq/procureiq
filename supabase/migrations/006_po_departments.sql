-- 006: ProcureIQ's own department list, per entity.
-- The existing `departments` table belongs to Finio (cost-centre structure) and is left untouched.
CREATE TABLE IF NOT EXISTS po_departments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, name)
);
ALTER TABLE po_departments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dept_read"   ON po_departments;
DROP POLICY IF EXISTS "dept_insert" ON po_departments;
DROP POLICY IF EXISTS "dept_delete" ON po_departments;
CREATE POLICY "dept_read"   ON po_departments FOR SELECT USING (company_id = ANY(fn_my_company_ids()));
CREATE POLICY "dept_insert" ON po_departments FOR INSERT WITH CHECK (company_id = ANY(fn_my_company_ids()) AND fn_has_permission(company_id, 'can_manage_users'));
CREATE POLICY "dept_delete" ON po_departments FOR DELETE USING (company_id = ANY(fn_my_company_ids()) AND fn_has_permission(company_id, 'can_manage_users'));
REVOKE ALL ON po_departments FROM anon;

-- Start every entity with the list the app has been using, so nothing changes until you edit it.
INSERT INTO po_departments (company_id, name)
SELECT c.id, d FROM companies c,
  unnest(ARRAY['IT','Finance','HR','GatewayOps','Compliance','FinOps','RevOps','Customer Success','Legal','Marketing','Sales','Admin']) AS d
ON CONFLICT (company_id, name) DO NOTHING;
