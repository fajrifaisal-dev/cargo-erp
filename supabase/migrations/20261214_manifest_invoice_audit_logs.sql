-- ============================================================================
-- MIGRASI AUDIT LOG & LAST UPDATED BY/AT UNTUK MANIFEST & INVOICE
-- ============================================================================

-- 1. Tambah kolom jejak terakhir diubah pada manifest_shipments & invoices
ALTER TABLE public.manifest_shipments
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by_name TEXT;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by_name TEXT;

-- 2. Tabel Audit Log Terpadu untuk Manifest & Invoice
CREATE TABLE IF NOT EXISTS public.entity_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('manifest', 'invoice')),
  entity_id UUID NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_name TEXT NOT NULL DEFAULT 'Admin',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_entity_activity_logs_lookup
  ON public.entity_activity_logs (company_id, entity_type, entity_id, created_at DESC);

ALTER TABLE public.entity_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "entity_activity_logs_tenant_select" ON public.entity_activity_logs;
CREATE POLICY "entity_activity_logs_tenant_select"
  ON public.entity_activity_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = entity_activity_logs.company_id
    )
  );

DROP POLICY IF EXISTS "entity_activity_logs_tenant_insert" ON public.entity_activity_logs;
CREATE POLICY "entity_activity_logs_tenant_insert"
  ON public.entity_activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = entity_activity_logs.company_id
    )
  );
