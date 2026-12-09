
-- ============================================================================
-- CARGO ERP: AKUNTANSI PRO UPGRADE (COA 4-LEVEL, ACCOUNT MAPPINGS, ANTI-DUP GL)
-- Idempotent migration script - safe to re-run in Supabase SQL Editor.
-- ============================================================================

-- 1. Extend chart_of_accounts with 4-level hierarchy columns
ALTER TABLE public.chart_of_accounts
  ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 4 CHECK (level BETWEEN 1 AND 4),
  ADD COLUMN IF NOT EXISTS parent_code TEXT NULL,
  ADD COLUMN IF NOT EXISTS is_postable BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_coa_company_level
  ON public.chart_of_accounts(company_id, level, code);

-- 2. Allow 'STT' as a journal_entries.source_type + add unique index to prevent double posting
ALTER TABLE public.journal_entries
  DROP CONSTRAINT IF EXISTS journal_entries_source_type_check;

ALTER TABLE public.journal_entries
  ADD CONSTRAINT journal_entries_source_type_check CHECK (
    source_type IN (
      'STT',
      'Invoice',
      'Payment',
      'HPP',
      'HPP_Payment',
      'CashIn',
      'CashOut',
      'Tax',
      'Memorial',
      'Closing'
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_entries_unique_source
  ON public.journal_entries(company_id, source_type, source_id)
  WHERE source_id IS NOT NULL;

-- 3. Create account_mappings table (auto-posting rules per company)
CREATE TABLE IF NOT EXISTS public.account_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  mapping_key TEXT NOT NULL,
  label TEXT NOT NULL,
  account_code TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, mapping_key)
);

CREATE INDEX IF NOT EXISTS idx_account_mappings_company
  ON public.account_mappings(company_id);

ALTER TABLE public.account_mappings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "account_mappings_select" ON public.account_mappings;
CREATE POLICY "account_mappings_select" ON public.account_mappings
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "account_mappings_write" ON public.account_mappings;
CREATE POLICY "account_mappings_write" ON public.account_mappings
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

-- 4. Update seed_default_coa() with full 4-Level Indonesian Logistics COA Hierarchy
CREATE OR REPLACE FUNCTION public.seed_default_coa(target_company_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.chart_of_accounts
    (company_id, code, name, account_type, normal_balance, is_cash_bank, level, parent_code, is_postable)
  VALUES
    -- LEVEL 1: KEPALA AKUN
    (target_company_id, '1', 'ASET', 'Asset', 'Debit', false, 1, NULL, false),
    (target_company_id, '2', 'KEWAJIBAN', 'Liability', 'Credit', false, 1, NULL, false),
    (target_company_id, '3', 'EKUITAS', 'Equity', 'Credit', false, 1, NULL, false),
    (target_company_id, '4', 'PENDAPATAN USAHA', 'Revenue', 'Credit', false, 1, NULL, false),
    (target_company_id, '5', 'BIAYA LANGSUNG (HPP)', 'COGS', 'Debit', false, 1, NULL, false),
    (target_company_id, '6', 'BEBAN OPERASIONAL', 'Expense', 'Debit', false, 1, NULL, false),

    -- LEVEL 2: KELOMPOK AKUN
    (target_company_id, '10', 'Aset Lancar', 'Asset', 'Debit', false, 2, '1', false),
    (target_company_id, '20', 'Kewajiban Lancar', 'Liability', 'Credit', false, 2, '2', false),
    (target_company_id, '30', 'Ekuitas & Laba', 'Equity', 'Credit', false, 2, '3', false),
    (target_company_id, '40', 'Pendapatan Logistik & Kargo', 'Revenue', 'Credit', false, 2, '4', false),
    (target_company_id, '50', 'Biaya Langsung Pengiriman (HPP)', 'COGS', 'Debit', false, 2, '5', false),
    (target_company_id, '60', 'Beban Umum & Administrasi Kantor', 'Expense', 'Debit', false, 2, '6', false),

    -- LEVEL 3: SUB-KELOMPOK
    (target_company_id, '110', 'Kas & Bank', 'Asset', 'Debit', false, 3, '10', false),
    (target_company_id, '120', 'Piutang Usaha', 'Asset', 'Debit', false, 3, '10', false),
    (target_company_id, '130', 'Pajak Dibayar Dimuka', 'Asset', 'Debit', false, 3, '10', false),
    (target_company_id, '210', 'Hutang Usaha & HPP', 'Liability', 'Credit', false, 3, '20', false),
    (target_company_id, '220', 'Hutang Pajak', 'Liability', 'Credit', false, 3, '20', false),
    (target_company_id, '310', 'Modal Pemilik', 'Equity', 'Credit', false, 3, '30', false),
    (target_company_id, '320', 'Laba Ditahan', 'Equity', 'Credit', false, 3, '30', false),
    (target_company_id, '410', 'Pendapatan Jasa Pengiriman', 'Revenue', 'Credit', false, 3, '40', false),
    (target_company_id, '510', 'HPP Operasional Manifest', 'COGS', 'Debit', false, 3, '50', false),
    (target_company_id, '610', 'Beban Operasional Kantor', 'Expense', 'Debit', false, 3, '60', false),

    -- LEVEL 4: AKUN TRANSAKSI (POSTABLE)
    (target_company_id, '1101', 'Kas Besar Operasional', 'Asset', 'Debit', true, 4, '110', true),
    (target_company_id, '1102', 'Bank Operasional Perusahaan', 'Asset', 'Debit', true, 4, '110', true),
    (target_company_id, '1201', 'Piutang Usaha Pelanggan (AR)', 'Asset', 'Debit', false, 4, '120', true),
    (target_company_id, '1301', 'Uang Muka Pajak PPh 23/15', 'Asset', 'Debit', false, 4, '130', true),
    (target_company_id, '2101', 'Hutang HPP & Vendor Pelayaran (AP)', 'Liability', 'Credit', false, 4, '210', true),
    (target_company_id, '2201', 'PPN Keluaran', 'Liability', 'Credit', false, 4, '220', true),
    (target_company_id, '3101', 'Modal Disetor', 'Equity', 'Credit', false, 4, '310', true),
    (target_company_id, '3201', 'Laba Ditahan / Laba Tahun Berjalan', 'Equity', 'Credit', false, 4, '320', true),
    (target_company_id, '4101', 'Pendapatan Jasa Pengiriman Kargo', 'Revenue', 'Credit', false, 4, '410', true),
    (target_company_id, '4102', 'Pendapatan Packing, Asuransi & Lainnya', 'Revenue', 'Credit', false, 4, '410', true),
    (target_company_id, '5101', 'Biaya HPP Freight Kapal & Kontainer', 'COGS', 'Debit', false, 4, '510', true),
    (target_company_id, '5102', 'Biaya HPP Uang Jalan, BBM & Tol', 'COGS', 'Debit', false, 4, '510', true),
    (target_company_id, '5103', 'Biaya HPP TKBM, Stuffing & Handling', 'COGS', 'Debit', false, 4, '510', true),
    (target_company_id, '5104', 'Biaya HPP Penerusan Vendor 3PL', 'COGS', 'Debit', false, 4, '510', true),
    (target_company_id, '6101', 'Beban Gaji Karyawan Kantor', 'Expense', 'Debit', false, 4, '610', true),
    (target_company_id, '6102', 'Beban Sewa Kantor & Gudang', 'Expense', 'Debit', false, 4, '610', true),
    (target_company_id, '6103', 'Beban Listrik, Air & Internet', 'Expense', 'Debit', false, 4, '610', true),
    (target_company_id, '6104', 'Beban ATK & Operasional Kantor', 'Expense', 'Debit', false, 4, '610', true),
    (target_company_id, '6105', 'Beban Pemasaran & Lain-lain', 'Expense', 'Debit', false, 4, '610', true)
  ON CONFLICT (company_id, code) DO UPDATE SET
    level = EXCLUDED.level,
    parent_code = EXCLUDED.parent_code,
    is_postable = EXCLUDED.is_postable;
END;
$$;

-- 5. Seed Default Account Mappings per Company
CREATE OR REPLACE FUNCTION public.seed_default_account_mappings(target_company_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.account_mappings (company_id, mapping_key, label, account_code)
  VALUES
    (target_company_id, 'stt_cash_debit', 'STT Tunai / Cash Lunas (Debit Kas/Bank)', '1101'),
    (target_company_id, 'stt_ar_debit', 'STT Invoice / COD Piutang (Debit AR)', '1201'),
    (target_company_id, 'stt_freight_revenue', 'Pendapatan Ongkir Freight STT (Kredit)', '4101'),
    (target_company_id, 'stt_addon_revenue', 'Pendapatan Packing, Asuransi & Lainnya (Kredit)', '4102'),
    (target_company_id, 'invoice_payment_debit', 'Pelunasan Invoice Pelanggan (Debit Bank)', '1102'),
    (target_company_id, 'hpp_payable_credit', 'Hutang HPP Manifest / Vendor (Kredit AP)', '2101'),
    (target_company_id, 'hpp_freight_debit', 'HPP Freight Kapal & Kontainer (Debit)', '5101'),
    (target_company_id, 'hpp_trip_debit', 'HPP Uang Jalan, BBM & Tol (Debit)', '5102'),
    (target_company_id, 'hpp_handling_debit', 'HPP TKBM, Stuffing & Handling (Debit)', '5103'),
    (target_company_id, 'hpp_vendor_debit', 'HPP Vendor 3PL & Lainnya (Debit)', '5104'),
    (target_company_id, 'tax_prepaid_debit', 'Bukti Potong Pajak PPh 23/15 (Debit)', '1301')
  ON CONFLICT (company_id, mapping_key) DO NOTHING;
END;
$$;
