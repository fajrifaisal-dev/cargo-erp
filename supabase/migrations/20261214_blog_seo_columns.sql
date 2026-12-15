-- ============================================================================
-- MIGRASI KOLOM SEO UNTUK TABEL BLOG_POSTS (TAHAP 3 — PHASE 1)
-- ============================================================================

ALTER TABLE public.blog_posts
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Berita Logistik',
  ADD COLUMN IF NOT EXISTS focus_keyword TEXT,
  ADD COLUMN IF NOT EXISTS meta_title TEXT,
  ADD COLUMN IF NOT EXISTS meta_description TEXT;
