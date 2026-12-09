-- ============================================================================
-- CARGO ERP: VERSI FULL PRO MIGRATION (PLAN 0, PLAN 1, PLAN 2, PLAN 4)
-- Idempotent migration script - safe to re-run in Supabase SQL Editor.
-- Zero breaking changes to Standard Mode (companies.plan_tier defaults to 'standard').
-- ============================================================================

-- ============================================================================
-- PLAN 0: FEATURE FLAG (VERSI STANDAR vs VERSI FULL PRO)
-- ============================================================================
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS plan_tier TEXT NOT NULL DEFAULT 'standard'
    CHECK (plan_tier IN ('standard', 'pro')),
  ADD COLUMN IF NOT EXISTS pro_activated_at TIMESTAMPTZ NULL;

-- ============================================================================
-- PLAN 1: OPERASIONAL ORDER STT LANJUTAN (MASTER TARIF)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tariffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NULL REFERENCES public.members(id) ON DELETE CASCADE,
  origin_city TEXT NOT NULL,
  destination_city TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'Port to Door',
  transport_via TEXT NOT NULL DEFAULT 'Laut',
  rate_per_kg NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (rate_per_kg >= 0),
  rate_per_cbm NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (rate_per_cbm >= 0),
  min_charge_kg NUMERIC(10, 2) NOT NULL DEFAULT 10 CHECK (min_charge_kg >= 0),
  estimated_days TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tariffs_company_route
  ON public.tariffs(company_id, origin_city, destination_city, is_active);

-- ============================================================================
-- PLAN 2: MANIFEST LANJUTAN & PROYEKSI HPP MANIFEST
-- ============================================================================
ALTER TABLE public.manifest_shipments
  ADD COLUMN IF NOT EXISTS manifest_type TEXT NOT NULL DEFAULT 'Container',
  ADD COLUMN IF NOT EXISTS container_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS seal_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS driver_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS plate_number TEXT NULL,
  ADD COLUMN IF NOT EXISTS etd DATE NULL,
  ADD COLUMN IF NOT EXISTS eta DATE NULL;

CREATE TABLE IF NOT EXISTS public.manifest_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  manifest_id UUID NOT NULL REFERENCES public.manifest_shipments(id) ON DELETE CASCADE,
  cost_category TEXT NOT NULL CHECK (
    cost_category IN (
      'Freight Kapal',
      'Uang Jalan',
      'BBM & Tol',
      'TKBM / Stuffing',
      'Vendor 3PL',
      'Handling',
      'Lainnya'
    )
  ),
  vendor_name TEXT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(15, 2) NOT NULL CHECK (amount >= 0),
  paid_amount NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  approval_status TEXT NOT NULL DEFAULT 'Draft'
    CHECK (approval_status IN ('Draft', 'Approved', 'Paid')),
  approved_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NULL,
  paid_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manifest_costs_company_manifest
  ON public.manifest_costs(company_id, manifest_id);
CREATE INDEX IF NOT EXISTS idx_manifest_costs_status
  ON public.manifest_costs(company_id, approval_status);

-- ============================================================================
-- PLAN 4: FINANCE & ACCOUNTING CORE (COA, CASHBOOK, PPH, DOUBLE-ENTRY GL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (
    account_type IN ('Asset', 'Liability', 'Equity', 'Revenue', 'COGS', 'Expense')
  ),
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('Debit', 'Credit')),
  is_cash_bank BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, code)
);

CREATE INDEX IF NOT EXISTS idx_coa_company_code
  ON public.chart_of_accounts(company_id, code);

CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('CashIn', 'CashOut')),
  cash_account_code TEXT NOT NULL DEFAULT '1102',
  contra_account_code TEXT NOT NULL,
  category TEXT NOT NULL,
  reference_number TEXT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_tx_company_date
  ON public.cash_transactions(company_id, transaction_date DESC);

CREATE TABLE IF NOT EXISTS public.tax_withholdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  certificate_number TEXT NOT NULL,
  tax_date DATE NOT NULL DEFAULT CURRENT_DATE,
  tax_type TEXT NOT NULL DEFAULT 'PPh 23',
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 2.00 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  base_amount NUMERIC(15, 2) NOT NULL CHECK (base_amount >= 0),
  withheld_amount NUMERIC(15, 2) NOT NULL CHECK (withheld_amount > 0),
  notes TEXT NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tax_withholdings_company_inv
  ON public.tax_withholdings(company_id, invoice_id);

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entry_number TEXT NOT NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('Invoice', 'Payment', 'HPP', 'HPP_Payment', 'CashIn', 'CashOut', 'Tax', 'Memorial', 'Closing')
  ),
  source_id UUID NULL,
  description TEXT NOT NULL,
  is_posted BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_company_date
  ON public.journal_entries(company_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS public.journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  debit NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  memo TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_company_account
  ON public.journal_lines(company_id, account_code);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry
  ON public.journal_lines(journal_entry_id);

CREATE TABLE IF NOT EXISTS public.accounting_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  period_year INTEGER NOT NULL,
  period_month INTEGER NOT NULL CHECK (period_month >= 1 AND period_month <= 12),
  is_closed BOOLEAN NOT NULL DEFAULT false,
  closed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ NULL,
  net_profit NUMERIC(15, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, period_year, period_month)
);

-- ============================================================================
-- HELPER FUNCTION: SEED DEFAULT INDONESIAN LOGISTICS COA PER COMPANY
-- ============================================================================
CREATE OR REPLACE FUNCTION public.seed_default_coa(target_company_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.chart_of_accounts (company_id, code, name, account_type, normal_balance, is_cash_bank)
  VALUES
    (target_company_id, '1101', 'Kas Besar Operasional', 'Asset', 'Debit', true),
    (target_company_id, '1102', 'Bank Operasional Perusahaan', 'Asset', 'Debit', true),
    (target_company_id, '1201', 'Piutang Usaha Pelanggan (AR)', 'Asset', 'Debit', false),
    (target_company_id, '1301', 'Uang Muka Pajak PPh 23/15', 'Asset', 'Debit', false),
    (target_company_id, '2101', 'Hutang HPP & Vendor Pelayaran (AP)', 'Liability', 'Credit', false),
    (target_company_id, '2201', 'PPN Keluaran', 'Liability', 'Credit', false),
    (target_company_id, '3101', 'Modal Disetor', 'Equity', 'Credit', false),
    (target_company_id, '3201', 'Laba Ditahan / Laba Tahun Berjalan', 'Equity', 'Credit', false),
    (target_company_id, '4101', 'Pendapatan Jasa Pengiriman Kargo', 'Revenue', 'Credit', false),
    (target_company_id, '4102', 'Pendapatan Packing, Asuransi & Lainnya', 'Revenue', 'Credit', false),
    (target_company_id, '5101', 'Biaya HPP Freight Kapal & Kontainer', 'COGS', 'Debit', false),
    (target_company_id, '5102', 'Biaya HPP Uang Jalan, BBM & Tol', 'COGS', 'Debit', false),
    (target_company_id, '5103', 'Biaya HPP TKBM, Stuffing & Handling', 'COGS', 'Debit', false),
    (target_company_id, '5104', 'Biaya HPP Penerusan Vendor 3PL', 'COGS', 'Debit', false),
    (target_company_id, '6101', 'Beban Gaji Karyawan Kantor', 'Expense', 'Debit', false),
    (target_company_id, '6102', 'Beban Sewa Kantor & Gudang', 'Expense', 'Debit', false),
    (target_company_id, '6103', 'Beban Listrik, Air & Internet', 'Expense', 'Debit', false),
    (target_company_id, '6104', 'Beban ATK & Operasional Kantor', 'Expense', 'Debit', false),
    (target_company_id, '6105', 'Beban Pemasaran & Lain-lain', 'Expense', 'Debit', false)
  ON CONFLICT (company_id, code) DO NOTHING;
END;
$$;

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY (RLS) & POLICIES ON ALL NEW TABLES
-- ============================================================================
ALTER TABLE public.tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manifest_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_withholdings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;

-- tariffs: all company roles can view & manage
DROP POLICY IF EXISTS "tariffs_select" ON public.tariffs;
CREATE POLICY "tariffs_select" ON public.tariffs
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "tariffs_write" ON public.tariffs;
CREATE POLICY "tariffs_write" ON public.tariffs
  FOR ALL TO authenticated
  USING (public.has_company_access(company_id))
  WITH CHECK (public.has_company_access(company_id));

-- manifest_costs: all company roles can view & insert Draft; Finance/Admin manage approval/payment
DROP POLICY IF EXISTS "manifest_costs_select" ON public.manifest_costs;
CREATE POLICY "manifest_costs_select" ON public.manifest_costs
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "manifest_costs_insert" ON public.manifest_costs;
CREATE POLICY "manifest_costs_insert" ON public.manifest_costs
  FOR INSERT TO authenticated
  WITH CHECK (public.has_company_access(company_id));

DROP POLICY IF EXISTS "manifest_costs_update" ON public.manifest_costs;
CREATE POLICY "manifest_costs_update" ON public.manifest_costs
  FOR UPDATE TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

DROP POLICY IF EXISTS "manifest_costs_delete" ON public.manifest_costs;
CREATE POLICY "manifest_costs_delete" ON public.manifest_costs
  FOR DELETE TO authenticated
  USING (public.has_company_access(company_id));

-- chart_of_accounts: all company roles can read; Finance/Admin can write
DROP POLICY IF EXISTS "coa_select" ON public.chart_of_accounts;
CREATE POLICY "coa_select" ON public.chart_of_accounts
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "coa_write" ON public.chart_of_accounts;
CREATE POLICY "coa_write" ON public.chart_of_accounts
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

-- cash_transactions: Finance/Admin full access; Marketing read-only
DROP POLICY IF EXISTS "cash_tx_select" ON public.cash_transactions;
CREATE POLICY "cash_tx_select" ON public.cash_transactions
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "cash_tx_write" ON public.cash_transactions;
CREATE POLICY "cash_tx_write" ON public.cash_transactions
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

-- tax_withholdings: Finance/Admin full access; Marketing read-only
DROP POLICY IF EXISTS "tax_wh_select" ON public.tax_withholdings;
CREATE POLICY "tax_wh_select" ON public.tax_withholdings
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "tax_wh_write" ON public.tax_withholdings;
CREATE POLICY "tax_wh_write" ON public.tax_withholdings
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

-- journal_entries & journal_lines: all company roles read; Finance/Admin write
DROP POLICY IF EXISTS "journal_entries_select" ON public.journal_entries;
CREATE POLICY "journal_entries_select" ON public.journal_entries
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "journal_entries_write" ON public.journal_entries;
CREATE POLICY "journal_entries_write" ON public.journal_entries
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

DROP POLICY IF EXISTS "journal_lines_select" ON public.journal_lines;
CREATE POLICY "journal_lines_select" ON public.journal_lines
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "journal_lines_write" ON public.journal_lines;
CREATE POLICY "journal_lines_write" ON public.journal_lines
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));

-- accounting_periods: all company roles read; Finance/Admin write
DROP POLICY IF EXISTS "accounting_periods_select" ON public.accounting_periods;
CREATE POLICY "accounting_periods_select" ON public.accounting_periods
  FOR SELECT TO authenticated
  USING (public.has_company_access(company_id));

DROP POLICY IF EXISTS "accounting_periods_write" ON public.accounting_periods;
CREATE POLICY "accounting_periods_write" ON public.accounting_periods
  FOR ALL TO authenticated
  USING (public.has_company_role(company_id, ARRAY['finance']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['finance']));
