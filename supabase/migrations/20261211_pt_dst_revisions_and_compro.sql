-- ============================================================================
-- MIGRASI PT. DST — 9 POIN REVISI OPERASIONAL, AUDIT LOG, PPN INVOICE & BLOG
-- ============================================================================

-- 1. Tambah kolom baru pada tabel shipments (Borongan, Handling Notes, Note Cetak STT, STT Kembali)
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS borongan_koli INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS borongan_kg NUMERIC(12, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS handling_notes TEXT,
  ADD COLUMN IF NOT EXISTS stt_notes TEXT,
  ADD COLUMN IF NOT EXISTS stt_return_date DATE,
  ADD COLUMN IF NOT EXISTS stt_return_notes TEXT,
  ADD COLUMN IF NOT EXISTS stt_return_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS stt_returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stt_returned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stt_returned_by_name TEXT;

-- Izinkan nilai 'Borongan' pada chargeable_type (drop constraint lama jika ada)
DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.shipments'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%chargeable_type%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.shipments DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE public.shipments
  ADD CONSTRAINT shipments_chargeable_type_check
  CHECK (chargeable_type IN ('Weight', 'Volume', 'Flat', 'Borongan'));

CREATE INDEX IF NOT EXISTS idx_shipments_stt_returned
  ON public.shipments (company_id, stt_return_date DESC)
  WHERE stt_returned_at IS NOT NULL;

-- 2. Tabel Audit Log Perubahan Status STT (Poin #4)
CREATE TABLE IF NOT EXISTS public.shipment_status_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_name TEXT NOT NULL DEFAULT 'System',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shipment_status_logs_lookup
  ON public.shipment_status_logs (company_id, shipment_id, created_at DESC);

ALTER TABLE public.shipment_status_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shipment_status_logs_tenant_select" ON public.shipment_status_logs;
CREATE POLICY "shipment_status_logs_tenant_select"
  ON public.shipment_status_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = shipment_status_logs.company_id
    )
  );

DROP POLICY IF EXISTS "shipment_status_logs_tenant_insert" ON public.shipment_status_logs;
CREATE POLICY "shipment_status_logs_tenant_insert"
  ON public.shipment_status_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = shipment_status_logs.company_id
    )
  );

-- 3. Kolom PPN Opsional & Kunci Manual pada tabel invoices (Poin #9 + Lock/Unlock)
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by_name TEXT;

-- 3B. Tambah Role 'director' (Direktur / Admin Brand per Ekspedisi) pada company_memberships & RLS
ALTER TABLE public.company_memberships
  DROP CONSTRAINT IF EXISTS company_memberships_role_check;

ALTER TABLE public.company_memberships
  ADD CONSTRAINT company_memberships_role_check
  CHECK (role IN ('director', 'finance', 'marketing'));

CREATE OR REPLACE FUNCTION public.can_manage_company_invoices(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_master_admin()
  OR EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    JOIN public.profiles p ON p.id = cm.user_id
    WHERE cm.user_id = auth.uid()
      AND cm.company_id = target_company_id
      AND cm.role IN ('director', 'finance')
      AND p.is_active = true
  );
$$;

DROP POLICY IF EXISTS "companies_director_update" ON public.companies;
CREATE POLICY "companies_director_update"
  ON public.companies FOR UPDATE
  TO authenticated
  USING (
    public.is_master_admin()
    OR EXISTS (
      SELECT 1
      FROM public.company_memberships cm
      JOIN public.profiles p ON p.id = cm.user_id
      WHERE cm.user_id = auth.uid()
        AND cm.company_id = companies.id
        AND cm.role = 'director'
        AND p.is_active = true
    )
  )
  WITH CHECK (
    public.is_master_admin()
    OR EXISTS (
      SELECT 1
      FROM public.company_memberships cm
      JOIN public.profiles p ON p.id = cm.user_id
      WHERE cm.user_id = auth.uid()
        AND cm.company_id = companies.id
        AND cm.role = 'director'
        AND p.is_active = true
    )
  );

-- 4. Tabel Blog / Artikel untuk Web Company Profile (Poin #7)
CREATE TABLE IF NOT EXISTS public.blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  excerpt TEXT,
  content TEXT NOT NULL,
  cover_image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  author_name TEXT NOT NULL DEFAULT 'Admin',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_published
  ON public.blog_posts (company_id, is_published, published_at DESC);

ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "blog_posts_public_read" ON public.blog_posts;
CREATE POLICY "blog_posts_public_read"
  ON public.blog_posts FOR SELECT
  TO anon, authenticated
  USING (
    is_published = TRUE
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = blog_posts.company_id
    )
  );

DROP POLICY IF EXISTS "blog_posts_tenant_write" ON public.blog_posts;
CREATE POLICY "blog_posts_tenant_write"
  ON public.blog_posts FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = blog_posts.company_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_master_admin = TRUE AND p.is_active = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.company_memberships cm
      WHERE cm.user_id = auth.uid() AND cm.company_id = blog_posts.company_id
    )
  );
