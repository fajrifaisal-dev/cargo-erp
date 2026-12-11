-- ============================================================================
-- CARGO ERP: Base Schema (6 Tabel Inti Operasional)
-- Idempotent — aman dijalankan pada database Supabase Self-Hosted baru.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Companies (Multi-Tenant Ekspedisi)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  phone TEXT,
  address TEXT,
  logo_url TEXT,
  bank_account TEXT,
  brand_color TEXT DEFAULT '#EA580C',
  brand_accent TEXT DEFAULT '#0F172A',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Members (Pelanggan Korporat / Shipper Langganan)
CREATE TABLE IF NOT EXISTS public.members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  payment_term_days INTEGER NOT NULL DEFAULT 14,
  credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_members_company ON public.members(company_id);

-- 3. Manifest Shipments (Daftar Muat Kapal / DM)
CREATE TABLE IF NOT EXISTS public.manifest_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  manifest_number TEXT NOT NULL,
  vendor_name TEXT NOT NULL,
  vessel_name TEXT,
  destination_city TEXT NOT NULL,
  departure_date DATE NOT NULL DEFAULT CURRENT_DATE,
  vendor_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Transit'
    CHECK (status IN ('Transit', 'Arrived', 'Completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, manifest_number)
);

CREATE INDEX IF NOT EXISTS idx_manifest_company ON public.manifest_shipments(company_id, departure_date DESC);

-- 4. Invoices (Faktur Penagihan Member)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  subtotal_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Unpaid'
    CHECK (status IN ('Unpaid', 'Partial', 'Paid', 'Cancelled')),
  paid_at TIMESTAMPTZ,
  payment_proof_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_invoices_company ON public.invoices(company_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_member ON public.invoices(member_id);

-- 5. Shipments (Resi / Surat Tanda Terima — STT)
CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  member_id UUID REFERENCES public.members(id) ON DELETE SET NULL,
  manifest_id UUID REFERENCES public.manifest_shipments(id) ON DELETE SET NULL,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  receipt_number TEXT NOT NULL,
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  pickup_date DATE,
  ref_number TEXT,
  sender_name TEXT NOT NULL,
  sender_phone TEXT,
  sender_address TEXT,
  receiver_name TEXT NOT NULL,
  receiver_phone TEXT,
  receiver_address TEXT,
  origin_city TEXT NOT NULL DEFAULT 'Surabaya',
  destination_city TEXT NOT NULL,
  delivery_province TEXT,
  service_type TEXT NOT NULL DEFAULT 'Reguler',
  transport_via TEXT NOT NULL DEFAULT 'Laut',
  goods_description TEXT NOT NULL,
  handling_instructions TEXT,
  chargeable_type TEXT NOT NULL DEFAULT 'Weight'
    CHECK (chargeable_type IN ('Weight', 'Volume', 'Flat', 'Borongan')),
  rate_per_unit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  shipping_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  packing_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  insurance_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  other_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_bill NUMERIC(14, 2) GENERATED ALWAYS AS (
    COALESCE(shipping_cost, 0)
    + COALESCE(packing_cost, 0)
    + COALESCE(insurance_cost, 0)
    + COALESCE(other_cost, 0)
  ) STORED,
  payment_type TEXT NOT NULL DEFAULT 'Cash'
    CHECK (payment_type IN ('Cash', 'COD', 'Invoice')),
  payment_status TEXT NOT NULL DEFAULT 'Unpaid'
    CHECK (payment_status IN ('Unpaid', 'Paid')),
  shipment_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (shipment_status IN ('Pending', 'Muat Kapal', 'Tiba Pelabuhan', 'Diterima Cabang')),
  received_date DATE,
  receiver_person TEXT,
  pod_photo_url TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, receipt_number)
);

CREATE INDEX IF NOT EXISTS idx_shipments_company_date ON public.shipments(company_id, booking_date DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_manifest ON public.shipments(manifest_id);
CREATE INDEX IF NOT EXISTS idx_shipments_invoice ON public.shipments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_shipments_member ON public.shipments(member_id);

-- 6. Shipment Items (Rincian Koli & Dimensi P x L x T)
CREATE TABLE IF NOT EXISTS public.shipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  koli_index INTEGER NOT NULL DEFAULT 1,
  package_type TEXT NOT NULL DEFAULT 'Koli',
  dim_p NUMERIC(10, 2) NOT NULL DEFAULT 0,
  dim_l NUMERIC(10, 2) NOT NULL DEFAULT 0,
  dim_t NUMERIC(10, 2) NOT NULL DEFAULT 0,
  actual_kg NUMERIC(10, 2) NOT NULL DEFAULT 0,
  volume_cbm NUMERIC(12, 4) GENERATED ALWAYS AS (
    (COALESCE(dim_p, 0) * COALESCE(dim_l, 0) * COALESCE(dim_t, 0)) / 1000000.0
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_shipment_items_shipment ON public.shipment_items(shipment_id);
