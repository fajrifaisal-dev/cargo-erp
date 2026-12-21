-- Soft delete (Tong Sampah) untuk Daftar Muat (Manifest)
-- Idempoten: aman dijalankan ulang
ALTER TABLE public.manifest_shipments
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_manifest_shipments_deleted_at
  ON public.manifest_shipments (company_id, deleted_at);
