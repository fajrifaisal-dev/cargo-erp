-- Tambahkan kolom Nomor Polisi, Supir, dan Kenek pada Daftar Muat (Manifest)
-- Idempoten: aman dijalankan ulang di database mana pun
ALTER TABLE public.manifest_shipments
  ADD COLUMN IF NOT EXISTS plate_number TEXT,
  ADD COLUMN IF NOT EXISTS driver_name TEXT,
  ADD COLUMN IF NOT EXISTS helper_name TEXT;
