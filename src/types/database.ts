export type PlanTier = 'standard' | 'pro';

export interface Company {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
  bank_account: string | null;
  brand_color: string | null;
  brand_accent: string | null;
  plan_tier?: PlanTier;
  pro_activated_at?: string | null;
  created_at: string;
}

export interface Member {
  id: string;
  company_id: string;
  name: string;
  phone: string | null;
  address: string | null;
  payment_term_days: number;
  credit_limit: number;
  created_at: string;
}

export interface ManifestShipment {
  id: string;
  company_id: string;
  manifest_number: string;
  vendor_name: string;
  vessel_name: string | null;
  destination_city: string;
  departure_date: string;
  vendor_cost: number;
  status: 'Transit' | 'Arrived' | 'Completed';
  manifest_type?: string | null;
  container_number?: string | null;
  seal_number?: string | null;
  driver_name?: string | null;
  helper_name?: string | null;
  plate_number?: string | null;
  etd?: string | null;
  eta?: string | null;
  created_at: string;
  deleted_at?: string | null;
  updated_at?: string | null;
  updated_by_name?: string | null;
  // Joins
  shipments_count?: number;
  total_packages?: number;
  total_weight?: number;
  total_cbm?: number;
  shipments?: Shipment[];
  activity_logs?: EntityActivityLog[];
}

export interface Invoice {
  id: string;
  company_id: string;
  member_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  subtotal_amount: number;
  discount_amount: number;
  tax_enabled?: boolean;
  tax_rate?: number;
  tax_amount?: number;
  total_amount: number;
  paid_amount: number;
  status: 'Unpaid' | 'Partial' | 'Paid' | 'Cancelled';
  is_locked?: boolean;
  locked_at?: string | null;
  locked_by_name?: string | null;
  paid_at: string | null;
  payment_proof_url: string | null;
  notes: string | null;
  created_at: string;
  deleted_at?: string | null;
  updated_at?: string | null;
  updated_by_name?: string | null;
  // Joins
  company?: Company;
  member?: Member;
  shipments?: Shipment[];
  activity_logs?: EntityActivityLog[];
}

export interface ShipmentItem {
  id: string;
  shipment_id: string;
  koli_index: number;
  package_type: string; // 'Koli' | 'Dus' | 'Peti' | 'Karung' | 'Roll'
  dim_p: number;
  dim_l: number;
  dim_t: number;
  actual_kg: number;
  volume_cbm: number; // Generated (dim_p * dim_l * dim_t) / 1000000
}

export interface Shipment {
  id: string;
  company_id: string;
  member_id: string | null;
  manifest_id: string | null;
  invoice_id: string | null;

  receipt_number: string;
  booking_date: string;
  pickup_date?: string | null;
  ref_number: string | null;

  sender_name: string;
  sender_phone: string | null;
  sender_address: string | null;
  receiver_name: string;
  receiver_phone: string | null;
  receiver_address: string | null;

  origin_city: string;
  destination_city: string;
  delivery_province: string | null;
  service_type: string; // 'Port to Door' | 'Door to Door' | 'Port to Port'
  transport_via: string; // 'Laut' | 'Darat' | 'Udara'

  goods_description: string;
  handling_instructions: string | null;
  dm_goods_description?: string | null;
  dm_notes?: string | null;

  chargeable_type: 'Weight' | 'Volume' | 'Flat' | 'Borongan';
  borongan_koli?: number | null;
  borongan_kg?: number | null;
  rate_per_unit: number;
  shipping_cost: number;
  packing_cost: number;
  insurance_cost: number;
  other_cost: number;
  tax_rate?: number | null;
  tax_amount?: number | null;
  handling_notes?: string | null;
  stt_notes?: string | null;
  total_bill: number; // Generated

  payment_type: 'Cash' | 'COD' | 'Invoice';
  payment_status: 'Unpaid' | 'Paid';
  shipment_status: 'Pending' | 'Muat Kapal' | 'Tiba Pelabuhan' | 'Diterima Cabang';

  received_date: string | null;
  receiver_person: string | null;
  pod_photo_url: string | null;
  stt_return_date?: string | null;
  stt_return_notes?: string | null;
  stt_return_photo_url?: string | null;
  stt_returned_at?: string | null;
  stt_returned_by?: string | null;
  stt_returned_by_name?: string | null;
  deleted_at?: string | null;

  created_at: string;

  // Joined relations
  company?: Company;
  member?: Member;
  manifest?: ManifestShipment;
  invoice?: { id: string; invoice_number: string } | null;
  items?: ShipmentItem[];
  status_logs?: ShipmentStatusLog[];
}

export interface ShipmentStatusLog {
  id: string;
  company_id: string;
  shipment_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  changed_by_name: string;
  notes: string | null;
  created_at: string;
}

export interface EntityActivityLog {
  id: string;
  company_id: string;
  entity_type: 'manifest' | 'invoice';
  entity_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  changed_by_name: string;
  notes: string | null;
  created_at: string;
}

export interface BlogPost {
  id: string;
  company_id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  category?: string | null;
  focus_keyword?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  is_published: boolean;
  published_at: string | null;
  author_name: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type TenantRole = 'director' | 'finance' | 'marketing';
export type UserRole = 'master_admin' | TenantRole;

export interface Profile {
  id: string;
  username: string;
  email: string;
  full_name: string;
  is_master_admin: boolean;
  is_active: boolean;
  created_at: string;
}

export interface CompanyMembership {
  id: string;
  user_id: string;
  company_id: string;
  role: TenantRole;
  created_at: string;
  company?: Company;
}

export interface Region {
  id: string;
  province: string;
  city: string;
  is_active: boolean;
  created_at: string;
}

// ============================================================================
// PRO MODULE TYPES (PLAN 1, PLAN 2, PLAN 4)
// ============================================================================

export interface Tariff {
  id: string;
  company_id: string;
  member_id: string | null;
  origin_city: string;
  destination_city: string;
  service_type: string;
  transport_via: string;
  rate_per_kg: number;
  rate_per_cbm: number;
  min_charge_kg: number;
  estimated_days: string | null;
  is_active: boolean;
  created_at: string;
  member?: { id: string; name: string } | null;
}

export type ManifestCostCategory =
  | 'Freight Kapal'
  | 'Uang Jalan'
  | 'BBM & Tol'
  | 'TKBM / Stuffing'
  | 'Vendor 3PL'
  | 'Handling'
  | 'Lainnya';

export type ManifestCostStatus = 'Draft' | 'Approved' | 'Paid';

export interface ManifestCost {
  id: string;
  company_id: string;
  manifest_id: string;
  cost_category: ManifestCostCategory;
  vendor_name: string | null;
  description: string;
  amount: number;
  paid_amount: number;
  approval_status: ManifestCostStatus;
  approved_by: string | null;
  approved_at: string | null;
  paid_at: string | null;
  created_by: string | null;
  created_at: string;
  manifest?: {
    id: string;
    manifest_number: string;
    destination_city: string;
    vessel_name: string | null;
    departure_date: string;
  } | null;
}

export type AccountType =
  | 'Asset'
  | 'Liability'
  | 'Equity'
  | 'Revenue'
  | 'COGS'
  | 'Expense';

export interface ChartOfAccount {
  id: string;
  company_id: string;
  code: string;
  name: string;
  account_type: AccountType;
  normal_balance: 'Debit' | 'Credit';
  is_cash_bank: boolean;
  is_active: boolean;
  level?: number;
  parent_code?: string | null;
  is_postable?: boolean;
  created_at: string;
}

export interface AccountMapping {
  id: string;
  company_id: string;
  mapping_key: string;
  label: string;
  account_code: string;
  updated_at: string;
}

export interface CashTransaction {
  id: string;
  company_id: string;
  transaction_date: string;
  transaction_type: 'CashIn' | 'CashOut';
  cash_account_code: string;
  contra_account_code: string;
  category: string;
  reference_number: string | null;
  description: string;
  amount: number;
  created_by: string | null;
  created_at: string;
}

export interface TaxWithholding {
  id: string;
  company_id: string;
  invoice_id: string;
  member_id: string;
  certificate_number: string;
  tax_date: string;
  tax_type: string;
  tax_rate: number;
  base_amount: number;
  withheld_amount: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  invoice?: { id: string; invoice_number: string; total_amount: number } | null;
  member?: { id: string; name: string } | null;
}

export interface JournalEntry {
  id: string;
  company_id: string;
  entry_number: string;
  entry_date: string;
  source_type:
    | 'STT'
    | 'Invoice'
    | 'Payment'
    | 'HPP'
    | 'HPP_Payment'
    | 'CashIn'
    | 'CashOut'
    | 'Tax'
    | 'Memorial'
    | 'Closing';
  source_id: string | null;
  description: string;
  is_posted: boolean;
  created_by: string | null;
  created_at: string;
  lines?: JournalLine[];
}

export interface JournalLine {
  id: string;
  journal_entry_id: string;
  company_id: string;
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  memo: string | null;
}

export interface AccountingPeriod {
  id: string;
  company_id: string;
  period_year: number;
  period_month: number;
  is_closed: boolean;
  closed_by: string | null;
  closed_at: string | null;
  net_profit: number;
  created_at: string;
}
