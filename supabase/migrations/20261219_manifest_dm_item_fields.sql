-- Kolom khusus Jenis Barang & Keterangan pada Daftar Muat (DM) agar tidak menimpa data asli STT
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS dm_goods_description TEXT,
  ADD COLUMN IF NOT EXISTS dm_notes TEXT;
