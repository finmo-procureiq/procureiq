-- 008: the `attachments` bucket had NO storage policies, so uploads/listing were silently blocked.
-- Access follows the PO: a user can read/upload files only for POs of entities they belong to.
-- Only touches rows where bucket_id = 'attachments' (Finio's buckets are unaffected).
DROP POLICY IF EXISTS "po_attach_select" ON storage.objects;
DROP POLICY IF EXISTS "po_attach_insert" ON storage.objects;
CREATE POLICY "po_attach_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'attachments' AND EXISTS (
  SELECT 1 FROM public.purchase_orders po
  WHERE po.id::text = (storage.foldername(name))[2] AND po.company_id = ANY(public.fn_my_company_ids())));
CREATE POLICY "po_attach_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'attachments' AND EXISTS (
  SELECT 1 FROM public.purchase_orders po
  WHERE po.id::text = (storage.foldername(name))[2] AND po.company_id = ANY(public.fn_my_company_ids())));
