'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireProFinanceManager, requireProPlan } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import { getCompanyMappingLookup } from './pro-accounting';
import {
  aggregateAccountBalances,
  AgingBucketKey,
  classifyAgingBucket,
  computeProfitAndLoss,
  ProfitAndLossSummary,
  validateJournalBalance,
} from '@/lib/pro-finance-calc';
import {
  AccountingPeriod,
  CashTransaction,
  ChartOfAccount,
  Invoice,
  JournalEntry,
  ManifestCost,
  ManifestCostCategory,
  TaxWithholding,
} from '@/types/database';

/* Memetakan kategori biaya HPP operasional Manifest ke kunci mapping COA otomatis (5101 Freight, 5102 Uang Jalan, 5103 TKBM/Handling, 5104 Vendor). */
function mapHppCategoryToMappingKey(category: ManifestCostCategory): string {
  switch (category) {
    case 'Freight Kapal':
      return 'hpp_freight_debit';
    case 'Uang Jalan':
    case 'BBM & Tol':
      return 'hpp_trip_debit';
    case 'TKBM / Stuffing':
    case 'Handling':
      return 'hpp_handling_debit';
    case 'Vendor 3PL':
    default:
      return 'hpp_vendor_debit';
  }
}

/* Memposting entri Jurnal Umum Double-Entry (header + lines) setelah memvalidasi keseimbangan Debit == Kredit. */
async function postBalancedJournal(params: {
  companyId: string;
  userId: string;
  entryDate: string;
  sourceType: JournalEntry['source_type'];
  sourceId?: string | null;
  description: string;
  lines: Array<{
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    memo?: string;
  }>;
}) {
  const check = validateJournalBalance(params.lines);
  if (!check.balanced) {
    throw new Error(
      `Jurnal tidak seimbang (Debit: ${check.totalDebit}, Kredit: ${check.totalCredit}).`
    );
  }

  const supabase = await createClient();
  const datePart = params.entryDate.replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  const entryNumber = `JRN-${datePart}-${rand}`;

  const { data: entry, error: entryErr } = await supabase
    .from('journal_entries')
    .insert({
      company_id: params.companyId,
      entry_number: entryNumber,
      entry_date: params.entryDate,
      source_type: params.sourceType,
      source_id: params.sourceId || null,
      description: params.description,
      is_posted: true,
      created_by: params.userId,
    })
    .select('id')
    .single();

  if (entryErr || !entry) {
    console.warn('[postBalancedJournal.entry]', entryErr?.message);
    return;
  }

  const lineRows = params.lines.map((l) => ({
    journal_entry_id: entry.id,
    company_id: params.companyId,
    account_code: l.account_code,
    account_name: l.account_name,
    debit: l.debit,
    credit: l.credit,
    memo: l.memo || null,
  }));

  const { error: lineErr } = await supabase.from('journal_lines').insert(lineRows);
  if (lineErr) {
    console.warn('[postBalancedJournal.lines]', lineErr.message);
  }
}

// ============================================================================
// 1. AGING PIUTANG (AR AGING REPORT)
// ============================================================================
export interface AgingInvoiceRow {
  invoice: Invoice;
  memberName: string;
  outstanding: number;
  overdueDays: number;
  bucket: AgingBucketKey;
}

export interface AgingReportData {
  rows: AgingInvoiceRow[];
  totals: Record<AgingBucketKey, number> & { grandTotal: number };
}

/* Menghitung Laporan Umur Piutang (AR Aging) dari seluruh invoice Unpaid/Partial dan mengelompokkan sisa tagihan ke 5 bucket keterlambatan. */
export async function getAgingReport(): Promise<AgingReportData> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { data } = await supabase
    .from('invoices')
    .select('*, member:members(id, name, phone, payment_term_days)')
    .eq('company_id', auth.activeCompanyId)
    .in('status', ['Unpaid', 'Partial'])
    .order('due_date', { ascending: true });

  const invoices = (data || []) as unknown as Invoice[];
  const now = new Date();
  const totals: Record<AgingBucketKey, number> & { grandTotal: number } = {
    current: 0,
    '1_30': 0,
    '31_60': 0,
    '61_90': 0,
    over_90: 0,
    grandTotal: 0,
  };

  const rows: AgingInvoiceRow[] = [];
  for (const inv of invoices) {
    const outstanding = Math.max(
      0,
      Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)
    );
    if (outstanding <= 0) continue;

    const { bucket, overdueDays } = classifyAgingBucket(inv.due_date, now);
    totals[bucket] += outstanding;
    totals.grandTotal += outstanding;

    rows.push({
      invoice: inv,
      memberName: inv.member?.name || 'Member',
      outstanding,
      overdueDays,
      bucket,
    });
  }

  return { rows, totals };
}

// ============================================================================
// 2. APPROVAL & PEMBAYARAN HPP MANIFEST + BUKTI POTONG PPH
// ============================================================================
/* Mengambil bundel data Approval HPP, riwayat Bukti Potong PPh, daftar invoice belum lunas, dan akun Kas/Bank Level 4 aktif untuk halaman Finance HPP & PPh. */
export async function getHppAndTaxData(): Promise<{
  costs: ManifestCost[];
  taxWithholdings: TaxWithholding[];
  unpaidInvoices: Invoice[];
  cashAccounts: ChartOfAccount[];
  canManageFinance: boolean;
}> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const [{ data: costs }, { data: taxes }, { data: invoices }, { data: coaData }] =
    await Promise.all([
      supabase
        .from('manifest_costs')
        .select(
          '*, manifest:manifest_shipments(id, manifest_number, destination_city, vessel_name, departure_date)'
        )
        .eq('company_id', auth.activeCompanyId)
        .order('created_at', { ascending: false }),
      supabase
        .from('tax_withholdings')
        .select(
          '*, invoice:invoices(id, invoice_number, total_amount), member:members(id, name)'
        )
        .eq('company_id', auth.activeCompanyId)
        .order('tax_date', { ascending: false }),
      supabase
        .from('invoices')
        .select('*, member:members(id, name)')
        .eq('company_id', auth.activeCompanyId)
        .in('status', ['Unpaid', 'Partial'])
        .order('invoice_date', { ascending: false }),
      supabase
        .from('chart_of_accounts')
        .select('*')
        .eq('company_id', auth.activeCompanyId)
        .eq('is_cash_bank', true)
        .eq('is_active', true)
        .order('code', { ascending: true }),
    ]);

  const cashAccounts = ((coaData || []) as ChartOfAccount[]).filter(
    (a) => a.is_postable !== false && (a.level === 4 || a.code.length >= 4)
  );

  return {
    costs: (costs || []) as unknown as ManifestCost[],
    taxWithholdings: (taxes || []) as unknown as TaxWithholding[],
    unpaidInvoices: (invoices || []) as unknown as Invoice[],
    cashAccounts,
    canManageFinance: auth.canManageInvoices,
  };
}

/* Menyetujui pengajuan HPP Manifest (Draft -> Approved) dan otomatis memposting jurnal pengakuan biaya: Debit Biaya HPP (51xx) / Kredit Hutang HPP (2101). */
export async function approveManifestCost(
  costId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { data: cost, error: fetchErr } = await supabase
    .from('manifest_costs')
    .select('*, manifest:manifest_shipments(manifest_number)')
    .eq('id', costId)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (fetchErr || !cost) {
    return { ok: false, error: 'Data biaya HPP tidak ditemukan.' };
  }
  if (cost.approval_status !== 'Draft') {
    return { ok: false, error: 'Biaya HPP ini sudah di-approve sebelumnya.' };
  }

  const nowIso = new Date().toISOString();
  const { error: updErr } = await supabase
    .from('manifest_costs')
    .update({
      approval_status: 'Approved',
      approved_by: auth.userId,
      approved_at: nowIso,
    })
    .eq('id', costId)
    .eq('company_id', auth.activeCompanyId);

  if (updErr) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'approveManifestCost',
        updErr,
        'Gagal menyetujui HPP Manifest.'
      ),
    };
  }

  const { map, coaNames } = await getCompanyMappingLookup(auth.activeCompanyId);
  const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;
  const hppKey = mapHppCategoryToMappingKey(
    cost.cost_category as ManifestCostCategory
  );
  const hppCode = map[hppKey] || '5101';
  const apCode = map.hpp_payable_credit || '2101';
  const manifestNo =
    (cost.manifest as { manifest_number?: string } | null)?.manifest_number || 'DM';
  const amount = Number(cost.amount || 0);

  await postBalancedJournal({
    companyId: auth.activeCompanyId,
    userId: auth.userId,
    entryDate: nowIso.slice(0, 10),
    sourceType: 'HPP',
    sourceId: cost.id,
    description: `Approval HPP ${manifestNo} — ${cost.cost_category}: ${cost.description}`,
    lines: [
      {
        account_code: hppCode,
        account_name: nameOf(hppCode),
        debit: amount,
        credit: 0,
      },
      {
        account_code: apCode,
        account_name: nameOf(apCode),
        debit: 0,
        credit: amount,
      },
    ],
  });

  revalidatePath('/pro/finance/hpp');
  revalidatePath('/pro/manifest-hpp');
  revalidatePath('/pro/finance/reports');
  return { ok: true };
}

/* Mencatat pelunasan HPP Manifest (Approved -> Paid) menggunakan akun Kas/Bank pilihan Finance dan otomatis memposting jurnal: Debit Hutang HPP (2101) / Kredit Kas/Bank. */
export async function payManifestCost(
  costId: string,
  cashAccountCode: string = '1102'
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { data: cost, error: fetchErr } = await supabase
    .from('manifest_costs')
    .select('*, manifest:manifest_shipments(manifest_number)')
    .eq('id', costId)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (fetchErr || !cost) {
    return { ok: false, error: 'Data biaya HPP tidak ditemukan.' };
  }
  if (cost.approval_status !== 'Approved') {
    return {
      ok: false,
      error: 'Biaya HPP harus berstatus Approved sebelum dibayar.',
    };
  }

  const nowIso = new Date().toISOString();
  const amount = Number(cost.amount || 0);
  const { error: updErr } = await supabase
    .from('manifest_costs')
    .update({
      approval_status: 'Paid',
      paid_amount: amount,
      paid_at: nowIso,
    })
    .eq('id', costId)
    .eq('company_id', auth.activeCompanyId);

  if (updErr) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'payManifestCost',
        updErr,
        'Gagal mencatat pembayaran HPP.'
      ),
    };
  }

  const { map, coaNames } = await getCompanyMappingLookup(auth.activeCompanyId);
  const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;
  const apCode = map.hpp_payable_credit || '2101';
  const manifestNo =
    (cost.manifest as { manifest_number?: string } | null)?.manifest_number || 'DM';

  await postBalancedJournal({
    companyId: auth.activeCompanyId,
    userId: auth.userId,
    entryDate: nowIso.slice(0, 10),
    sourceType: 'HPP_Payment',
    sourceId: cost.id,
    description: `Pembayaran HPP ${manifestNo} — ${cost.vendor_name || cost.cost_category}`,
    lines: [
      {
        account_code: apCode,
        account_name: nameOf(apCode),
        debit: amount,
        credit: 0,
      },
      {
        account_code: cashAccountCode,
        account_name: nameOf(cashAccountCode),
        debit: 0,
        credit: amount,
      },
    ],
  });

  revalidatePath('/pro/finance/hpp');
  revalidatePath('/pro/manifest-hpp');
  revalidatePath('/pro/finance/reports');
  return { ok: true };
}

/* Mencatat Bukti Potong PPh 23/15 pelanggan, memotong sisa piutang invoice secara otomatis, dan memposting jurnal: Debit Uang Muka PPh (1301) / Kredit Piutang (1201). */
export async function createTaxWithholding(payload: {
  invoice_id: string;
  certificate_number: string;
  tax_date: string;
  tax_type: string;
  tax_rate: number;
  notes?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { data: inv, error: invErr } = await supabase
    .from('invoices')
    .select('id, invoice_number, member_id, total_amount, paid_amount')
    .eq('id', payload.invoice_id)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (invErr || !inv) {
    return { ok: false, error: 'Invoice tidak ditemukan.' };
  }

  const baseAmount = Number(inv.total_amount || 0);
  const remaining = Math.max(0, baseAmount - Number(inv.paid_amount || 0));
  const rate = Math.max(0, Math.min(100, Number(payload.tax_rate) || 0));
  const withheldAmount = Math.round((baseAmount * rate) / 100);
  if (withheldAmount <= 0 || !payload.certificate_number.trim()) {
    return {
      ok: false,
      error: 'Nomor bukti potong dan tarif pajak (> 0%) wajib diisi.',
    };
  }
  if (withheldAmount > remaining) {
    return {
      ok: false,
      error: `Nilai potongan PPh (Rp ${withheldAmount.toLocaleString('id-ID')}) melebihi sisa piutang invoice (Rp ${remaining.toLocaleString('id-ID')}).`,
    };
  }

  const { data: created, error: insErr } = await supabase
    .from('tax_withholdings')
    .insert({
      company_id: auth.activeCompanyId,
      invoice_id: inv.id,
      member_id: inv.member_id,
      certificate_number: payload.certificate_number.trim(),
      tax_date: payload.tax_date || new Date().toISOString().slice(0, 10),
      tax_type: payload.tax_type || 'PPh 23',
      tax_rate: rate,
      base_amount: baseAmount,
      withheld_amount: withheldAmount,
      notes: payload.notes?.trim() || null,
      created_by: auth.userId,
    })
    .select('id')
    .single();

  if (insErr) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'createTaxWithholding',
        insErr,
        'Gagal menyimpan Bukti Potong PPh.'
      ),
    };
  }

  const newPaid = Math.min(
    baseAmount,
    Number(inv.paid_amount || 0) + withheldAmount
  );
  const newStatus = newPaid >= baseAmount ? 'Paid' : 'Partial';
  await supabase
    .from('invoices')
    .update({ paid_amount: newPaid, status: newStatus })
    .eq('id', inv.id)
    .eq('company_id', auth.activeCompanyId);

  const { map, coaNames } = await getCompanyMappingLookup(auth.activeCompanyId);
  const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;
  const taxCode = map.tax_prepaid_debit || '1301';
  const arCode = map.stt_ar_debit || '1201';

  await postBalancedJournal({
    companyId: auth.activeCompanyId,
    userId: auth.userId,
    entryDate: payload.tax_date || new Date().toISOString().slice(0, 10),
    sourceType: 'Tax',
    sourceId: created?.id || inv.id,
    description: `Bukti Potong ${payload.tax_type} (${payload.certificate_number.trim()}) — ${inv.invoice_number}`,
    lines: [
      {
        account_code: taxCode,
        account_name: nameOf(taxCode),
        debit: withheldAmount,
        credit: 0,
      },
      {
        account_code: arCode,
        account_name: nameOf(arCode),
        debit: 0,
        credit: withheldAmount,
      },
    ],
  });

  revalidatePath('/pro/finance/hpp');
  revalidatePath('/pro/finance/aging');
  revalidatePath('/pro/finance/reports');
  revalidatePath('/invoices');
  return { ok: true };
}

// ============================================================================
// 3. KAS/BANK & BEBAN OPERASIONAL KANTOR
// ============================================================================
/* Mengambil riwayat transaksi Buku Kas/Bank non-STT beserta daftar akun COA aktif (auto-seed COA default jika tenant belum memilikinya). */
export async function getCashbookData(): Promise<{
  transactions: CashTransaction[];
  accounts: ChartOfAccount[];
  canManageFinance: boolean;
}> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  let { data: accounts } = await supabase
    .from('chart_of_accounts')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('code', { ascending: true });

  if (!accounts || accounts.length === 0) {
    await supabase.rpc('seed_default_coa', {
      target_company_id: auth.activeCompanyId,
    });
    const refreshed = await supabase
      .from('chart_of_accounts')
      .select('*')
      .eq('company_id', auth.activeCompanyId)
      .order('code', { ascending: true });
    accounts = refreshed.data || [];
  }

  const { data: txData } = await supabase
    .from('cash_transactions')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  return {
    transactions: (txData || []) as CashTransaction[],
    accounts: (accounts || []) as ChartOfAccount[],
    canManageFinance: auth.canManageInvoices,
  };
}

/* Menyimpan transaksi Kas Keluar (Beban Operasional Kantor 6xxx) atau Kas Masuk Non-STT lalu otomatis membentuk Jurnal Double-Entry seimbang. */
export async function createCashTransaction(payload: {
  transaction_date: string;
  transaction_type: 'CashIn' | 'CashOut';
  cash_account_code: string;
  contra_account_code: string;
  reference_number?: string;
  description: string;
  amount: number;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const amount = Math.max(0, Number(payload.amount) || 0);
  if (!payload.description.trim() || amount <= 0 || !payload.contra_account_code) {
    return {
      ok: false,
      error: 'Akun lawan, keterangan, dan nominal (> 0) wajib diisi.',
    };
  }

  const { data: coaList } = await supabase
    .from('chart_of_accounts')
    .select('code, name')
    .eq('company_id', auth.activeCompanyId)
    .in('code', [payload.cash_account_code, payload.contra_account_code]);

  const coaMap = Object.fromEntries(
    (coaList || []).map((a) => [a.code, a.name])
  );
  const cashName = coaMap[payload.cash_account_code] || 'Kas/Bank Operasional';
  const contraName = coaMap[payload.contra_account_code] || payload.contra_account_code;

  const { data: created, error } = await supabase
    .from('cash_transactions')
    .insert({
      company_id: auth.activeCompanyId,
      transaction_date:
        payload.transaction_date || new Date().toISOString().slice(0, 10),
      transaction_type: payload.transaction_type,
      cash_account_code: payload.cash_account_code,
      contra_account_code: payload.contra_account_code,
      category: contraName,
      reference_number: payload.reference_number?.trim() || null,
      description: payload.description.trim(),
      amount,
      created_by: auth.userId,
    })
    .select('id')
    .single();

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'createCashTransaction',
        error,
        'Gagal mencatat transaksi Kas/Bank.'
      ),
    };
  }

  const lines =
    payload.transaction_type === 'CashOut'
      ? [
          {
            account_code: payload.contra_account_code,
            account_name: contraName,
            debit: amount,
            credit: 0,
          },
          {
            account_code: payload.cash_account_code,
            account_name: cashName,
            debit: 0,
            credit: amount,
          },
        ]
      : [
          {
            account_code: payload.cash_account_code,
            account_name: cashName,
            debit: amount,
            credit: 0,
          },
          {
            account_code: payload.contra_account_code,
            account_name: contraName,
            debit: 0,
            credit: amount,
          },
        ];

  await postBalancedJournal({
    companyId: auth.activeCompanyId,
    userId: auth.userId,
    entryDate: payload.transaction_date || new Date().toISOString().slice(0, 10),
    sourceType: payload.transaction_type,
    sourceId: created?.id || null,
    description: `${payload.transaction_type === 'CashOut' ? 'Kas Keluar' : 'Kas Masuk'}: ${payload.description.trim()}`,
    lines,
  });

  revalidatePath('/pro/finance/cashbook');
  revalidatePath('/pro/finance/reports');
  return { ok: true };
}

// ============================================================================
// 4. LAPORAN KEUANGAN (100% SINGLE SOURCE OF TRUTH DARI DOUBLE-ENTRY GL)
// ============================================================================
export interface AccountBalanceLine {
  code: string;
  name: string;
  parent_code: string | null;
  parent_name: string | null;
  account_type: ChartOfAccount['account_type'];
  is_cash_bank: boolean;
  amount: number;
}

export interface FinancialReportBundle {
  filters: { dateFrom: string; dateTo: string };
  pnl: ProfitAndLossSummary;
  revenueAccounts: AccountBalanceLine[];
  cogsAccounts: AccountBalanceLine[];
  expenseAccounts: AccountBalanceLine[];
  balanceSheet: {
    assetAccounts: AccountBalanceLine[];
    liabilityAccounts: AccountBalanceLine[];
    equityAccounts: AccountBalanceLine[];
    currentPeriodProfit: number;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
    totalLiabilitiesAndEquity: number;
    isBalanced: boolean;
  };
  cashFlow: {
    cashAccounts: AccountBalanceLine[];
    totalCashIn: number;
    totalCashOut: number;
    netCashFlow: number;
  };
  journalCount: number;
  periods: AccountingPeriod[];
  canManageFinance: boolean;
}

/* Menyusun Laporan Keuangan lengkap (Laba Rugi, Neraca, dan Arus Kas) 100% dari Single Source of Truth tabel journal_lines dalam rentang tanggal opsional. */
export async function getFinancialReports(options?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<FinancialReportBundle> {
  const auth = await requireProPlan();
  const supabase = await createClient();
  const dateFrom = options?.dateFrom?.trim() || '';
  const dateTo = options?.dateTo?.trim() || '';

  let { data: coaData } = await supabase
    .from('chart_of_accounts')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('code', { ascending: true });

  if (!coaData || coaData.length === 0) {
    await supabase.rpc('seed_default_coa', {
      target_company_id: auth.activeCompanyId,
    });
    const refreshed = await supabase
      .from('chart_of_accounts')
      .select('*')
      .eq('company_id', auth.activeCompanyId)
      .order('code', { ascending: true });
    coaData = refreshed.data || [];
  }

  let entriesQuery = supabase
    .from('journal_entries')
    .select('id, entry_date, lines:journal_lines(account_code, account_name, debit, credit)')
    .eq('company_id', auth.activeCompanyId);

  if (dateFrom) {
    entriesQuery = entriesQuery.gte('entry_date', dateFrom);
  }
  if (dateTo) {
    entriesQuery = entriesQuery.lte('entry_date', dateTo);
  }

  const [{ data: entriesData }, { data: periods }] = await Promise.all([
    entriesQuery,
    supabase
      .from('accounting_periods')
      .select('*')
      .eq('company_id', auth.activeCompanyId)
      .order('period_year', { ascending: false })
      .order('period_month', { ascending: false }),
  ]);

  const accounts = (coaData || []) as ChartOfAccount[];
  const nameByCode: Record<string, string> = {};
  for (const a of accounts) nameByCode[a.code] = a.name;

  const postableAccounts = accounts.filter(
    (a) => a.is_postable !== false && (a.level === 4 || a.code.length >= 4)
  );
  const normalBalanceMap: Record<string, 'Debit' | 'Credit'> = {};
  const cashCodes = new Set<string>();
  for (const a of postableAccounts) {
    normalBalanceMap[a.code] = a.normal_balance;
    if (a.is_cash_bank) cashCodes.add(a.code);
  }

  const entries = (entriesData || []) as unknown as Array<{
    id: string;
    entry_date: string;
    lines: Array<{
      account_code: string;
      account_name: string;
      debit: number;
      credit: number;
    }>;
  }>;
  const lines = entries.flatMap((e) => e.lines || []);
  const journalCount = entries.length;

  const balances = aggregateAccountBalances(lines, normalBalanceMap);

  const toLine = (a: ChartOfAccount): AccountBalanceLine => ({
    code: a.code,
    name: a.name,
    parent_code: a.parent_code || null,
    parent_name: a.parent_code ? nameByCode[a.parent_code] || a.parent_code : null,
    account_type: a.account_type,
    is_cash_bank: a.is_cash_bank,
    amount: balances[a.code] || 0,
  });

  const revenueAccounts = postableAccounts
    .filter((a) => a.account_type === 'Revenue')
    .map(toLine);
  const cogsAccounts = postableAccounts
    .filter((a) => a.account_type === 'COGS')
    .map(toLine);
  const expenseAccounts = postableAccounts
    .filter((a) => a.account_type === 'Expense')
    .map(toLine);

  const totalRevenue = revenueAccounts.reduce((s, a) => s + a.amount, 0);
  const totalCogs = cogsAccounts.reduce((s, a) => s + a.amount, 0);
  const totalOpex = expenseAccounts.reduce((s, a) => s + a.amount, 0);
  const pnl = computeProfitAndLoss(totalRevenue, totalCogs, totalOpex);

  const assetAccounts = postableAccounts
    .filter((a) => a.account_type === 'Asset')
    .map(toLine);
  const liabilityAccounts = postableAccounts
    .filter((a) => a.account_type === 'Liability')
    .map(toLine);
  const equityAccounts = postableAccounts
    .filter((a) => a.account_type === 'Equity')
    .map(toLine);

  const totalAssets = assetAccounts.reduce((s, a) => s + a.amount, 0);
  const totalLiabilities = liabilityAccounts.reduce((s, a) => s + a.amount, 0);
  const baseEquity = equityAccounts.reduce((s, a) => s + a.amount, 0);
  const totalEquity = baseEquity + pnl.netProfit;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
  const isBalanced = Math.abs(totalAssets - totalLiabilitiesAndEquity) < 1;

  // Cash Flow from Cash/Bank accounts in journal_lines
  let totalCashIn = 0;
  let totalCashOut = 0;
  for (const l of lines) {
    if (cashCodes.has(l.account_code)) {
      totalCashIn += Number(l.debit || 0);
      totalCashOut += Number(l.credit || 0);
    }
  }
  const cashAccounts = assetAccounts.filter((a) => a.is_cash_bank);

  return {
    filters: { dateFrom, dateTo },
    pnl,
    revenueAccounts,
    cogsAccounts,
    expenseAccounts,
    balanceSheet: {
      assetAccounts,
      liabilityAccounts,
      equityAccounts,
      currentPeriodProfit: pnl.netProfit,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity,
      isBalanced,
    },
    cashFlow: {
      cashAccounts,
      totalCashIn,
      totalCashOut,
      netCashFlow: totalCashIn - totalCashOut,
    },
    journalCount: journalCount || 0,
    periods: (periods || []) as AccountingPeriod[],
    canManageFinance: auth.canManageInvoices,
  };
}

/* Mengunci periode akuntansi bulanan (Tutup Buku) dan menyimpan snapshot laba bersih periode tersebut ke tabel accounting_periods. */
export async function closeAccountingPeriod(
  year: number,
  month: number,
  netProfit: number
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { error } = await supabase.from('accounting_periods').upsert(
    {
      company_id: auth.activeCompanyId,
      period_year: year,
      period_month: month,
      is_closed: true,
      closed_by: auth.userId,
      closed_at: new Date().toISOString(),
      net_profit: netProfit,
    },
    { onConflict: 'company_id,period_year,period_month' }
  );

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'closeAccountingPeriod',
        error,
        'Gagal menutup buku periode.'
      ),
    };
  }

  revalidatePath('/pro/finance/reports');
  return { ok: true };
}
