-- Migrasi PPN Opsional pada STT (Default 0 / Non-PPN; jika dicentang default 1,1%)
-- Aman dijalankan ulang (idempotent) dan mempertahankan seluruh data STT existing.

BEGIN;

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.shipments
  DROP COLUMN IF EXISTS total_bill;

ALTER TABLE public.shipments
  ADD COLUMN total_bill NUMERIC(14, 2) GENERATED ALWAYS AS (
    COALESCE(shipping_cost, 0)
    + COALESCE(packing_cost, 0)
    + COALESCE(insurance_cost, 0)
    + COALESCE(other_cost, 0)
    + COALESCE(tax_amount, 0)
  ) STORED;

COMMIT;
