'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireProFinanceManager, requireProPlan } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import {
  aggregateAccountBalances,
  computeLedgerRunningBalance,
  LedgerMovementWithBalance,
  validateJournalBalance,
} from '@/lib/pro-finance-calc';
import {
  AccountMapping,
  AccountType,
  ChartOfAccount,
  JournalEntry,
} from '@/types/database';

const DEFAULT_MAPPING_FALLBACK: Record<string, string> = {
  stt_cash_debit: '1101',
  stt_ar_debit: '1201',
  stt_freight_revenue: '4101',
  stt_addon_revenue: '4102',
  invoice_payment_debit: '1102',
  hpp_payable_credit: '2101',
  hpp_freight_debit: '5101',
  hpp_trip_debit: '5102',
  hpp_handling_debit: '5103',
  hpp_vendor_debit: '5104',
  tax_prepaid_debit: '1301',
};

/* Mengambil hierarki Master COA 4-level, aturan Account Mapping otomatis, serta menghitung saldo live tiap akun Level 4 lalu menggulungnya (rollup) ke induk Level 3, 2, dan 1. */
export async function getCoaAndMappings(): Promise<{
  accounts: ChartOfAccount[];
  mappings: AccountMapping[];
  balanceByCode: Record<string, number>;
  canManageFinance: boolean;
}> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  let { data: accounts } = await supabase
    .from('chart_of_accounts')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('code', { ascending: true });

  const hasHierarchy = (accounts || []).some((a) => Number(a.level) === 1);
  if (!accounts || accounts.length === 0 || !hasHierarchy) {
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

  let { data: mappings } = await supabase
    .from('account_mappings')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .order('mapping_key', { ascending: true });

  if (!mappings || mappings.length === 0) {
    await supabase.rpc('seed_default_account_mappings', {
      target_company_id: auth.activeCompanyId,
    });
    const refreshedMap = await supabase
      .from('account_mappings')
      .select('*')
      .eq('company_id', auth.activeCompanyId)
      .order('mapping_key', { ascending: true });
    mappings = refreshedMap.data || [];
  }

  // Compute live balances from journal_lines + rollup to Level 3, 2, 1 parents
  const { data: lines } = await supabase
    .from('journal_lines')
    .select('account_code, debit, credit')
    .eq('company_id', auth.activeCompanyId);

  const coaList = (accounts || []) as ChartOfAccount[];
  const normalMap: Record<string, 'Debit' | 'Credit'> = {};
  const parentMap: Record<string, string | null> = {};
  for (const a of coaList) {
    normalMap[a.code] = a.normal_balance;
    parentMap[a.code] = a.parent_code || null;
  }

  const leafBalances = aggregateAccountBalances(
    (lines || []) as Array<{ account_code: string; debit: number; credit: number }>,
    normalMap
  );

  const balanceByCode: Record<string, number> = { ...leafBalances };
  // Rollup each leaf balance up through its parent chain (Lv4 -> Lv3 -> Lv2 -> Lv1)
  for (const [code, val] of Object.entries(leafBalances)) {
    let currParent = parentMap[code] || null;
    let guard = 0;
    while (currParent && guard < 5) {
      balanceByCode[currParent] =
        Math.round(((balanceByCode[currParent] || 0) + val) * 100) / 100;
      currParent = parentMap[currParent] || null;
      guard++;
    }
  }

  return {
    accounts: coaList,
    mappings: (mappings || []) as AccountMapping[],
    balanceByCode,
    canManageFinance: auth.canManageInvoices,
  };
}

/* Memperbarui nama, posisi saldo normal (Debit/Kredit), flag Kas/Bank, dan status aktif akun COA tanpa mengubah kode akun historis. */
export async function updateCoaAccount(
  id: string,
  payload: {
    name: string;
    normal_balance?: 'Debit' | 'Credit';
    is_cash_bank: boolean;
    is_active: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const cleanName = payload.name.trim();
  if (!cleanName) {
    return { ok: false, error: 'Nama akun wajib diisi.' };
  }

  const updateFields: Record<string, unknown> = {
    name: cleanName,
    is_cash_bank: Boolean(payload.is_cash_bank),
    is_active: Boolean(payload.is_active),
  };
  if (payload.normal_balance) {
    updateFields.normal_balance = payload.normal_balance;
  }

  const { error } = await supabase
    .from('chart_of_accounts')
    .update(updateFields)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'updateCoaAccount',
        error,
        'Gagal memperbarui akun COA.'
      ),
    };
  }

  revalidatePath('/pro/accounting/coa');
  revalidatePath('/pro/accounting/ledger');
  revalidatePath('/pro/finance/cashbook');
  revalidatePath('/pro/finance/reports');
  return { ok: true };
}

/* Melakukan Soft Delete (arsip: is_active = false) atau Restore akun COA agar riwayat jurnal lama tetap utuh dan tidak rusak. */
export async function toggleCoaAccountActive(
  id: string,
  isActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { error } = await supabase
    .from('chart_of_accounts')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'toggleCoaAccountActive',
        error,
        'Gagal mengubah status arsip akun COA.'
      ),
    };
  }

  revalidatePath('/pro/accounting/coa');
  revalidatePath('/pro/accounting/ledger');
  revalidatePath('/pro/finance/cashbook');
  return { ok: true };
}

/* Membuat akun COA baru pada Level 1, 2, 3, atau 4; mewarisi tipe akun induk untuk Level 2–4 dan menandai hanya Level 4 sebagai akun postable (bisa dijurnal). */
export async function createCoaAccount(payload: {
  level?: number;
  parent_code?: string | null;
  code: string;
  name: string;
  account_type?: AccountType;
  normal_balance?: 'Debit' | 'Credit';
  is_cash_bank?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const level = Math.min(4, Math.max(1, Number(payload.level) || 4));
  const cleanCode = payload.code.trim();
  const cleanName = payload.name.trim();

  if (!/^[0-9]{1,8}$/.test(cleanCode)) {
    return {
      ok: false,
      error: 'Kode akun harus berupa angka (contoh: 7, 12, 121, atau 1103).',
    };
  }
  if (!cleanName) {
    return { ok: false, error: 'Nama akun wajib diisi.' };
  }

  let accountType: AccountType = payload.account_type || 'Asset';
  let normalBalance: 'Debit' | 'Credit' = payload.normal_balance || 'Debit';
  let parentCode: string | null = null;

  if (level > 1) {
    if (!payload.parent_code) {
      return {
        ok: false,
        error: `Akun Level ${level} wajib memilih akun induk Level ${level - 1}.`,
      };
    }
    const { data: parent } = await supabase
      .from('chart_of_accounts')
      .select('code, account_type, normal_balance')
      .eq('company_id', auth.activeCompanyId)
      .eq('code', payload.parent_code)
      .maybeSingle();

    if (!parent) {
      return {
        ok: false,
        error: `Akun induk Level ${level - 1} tidak ditemukan.`,
      };
    }
    accountType = parent.account_type as AccountType;
    normalBalance =
      payload.normal_balance || (parent.normal_balance as 'Debit' | 'Credit');
    parentCode = parent.code;
  }

  const isPostable = level === 4;

  const { error } = await supabase.from('chart_of_accounts').insert({
    company_id: auth.activeCompanyId,
    code: cleanCode,
    name: cleanName,
    account_type: accountType,
    normal_balance: normalBalance,
    is_cash_bank: isPostable ? Boolean(payload.is_cash_bank) : false,
    is_active: true,
    level,
    parent_code: parentCode,
    is_postable: isPostable,
  });

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'createCoaAccount',
        error,
        'Gagal menambah akun COA baru (kode mungkin sudah dipakai).'
      ),
    };
  }

  revalidatePath('/pro/accounting/coa');
  revalidatePath('/pro/finance/cashbook');
  revalidatePath('/pro/accounting/ledger');
  return { ok: true };
}

/* Memperbarui konfigurasi Account Mapping 1:1 agar transaksi operasional (STT, Invoice, HPP, PPh) otomatis masuk ke kode akun COA yang diinginkan Finance. */
export async function updateAccountMapping(
  mappingKey: string,
  accountCode: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();

  const { error } = await supabase
    .from('account_mappings')
    .update({
      account_code: accountCode.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('company_id', auth.activeCompanyId)
    .eq('mapping_key', mappingKey);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'updateAccountMapping',
        error,
        'Gagal memperbarui mapping akun.'
      ),
    };
  }

  revalidatePath('/pro/accounting/coa');
  return { ok: true };
}

/* Mengambil peta mapping akun otomatis dan kamus nama akun COA milik perusahaan dengan fallback ke kode standar logistik jika belum dikustomisasi. */
export async function getCompanyMappingLookup(companyId: string): Promise<{
  map: Record<string, string>;
  coaNames: Record<string, string>;
}> {
  const supabase = await createClient();
  const [{ data: mappings }, { data: coa }] = await Promise.all([
    supabase
      .from('account_mappings')
      .select('mapping_key, account_code')
      .eq('company_id', companyId),
    supabase
      .from('chart_of_accounts')
      .select('code, name')
      .eq('company_id', companyId),
  ]);

  const map: Record<string, string> = { ...DEFAULT_MAPPING_FALLBACK };
  for (const m of mappings || []) {
    map[m.mapping_key] = m.account_code;
  }

  const coaNames: Record<string, string> = {};
  for (const a of coa || []) {
    coaNames[a.code] = a.name;
  }

  return { map, coaNames };
}

/* Menulis entri Jurnal Double-Entry secara idempoten (anti-duplikat berdasarkan companyId + sourceType + sourceId) setelah memvalidasi Debit == Kredit. */
export async function insertIdempotentJournal(params: {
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
}): Promise<boolean> {
  const check = validateJournalBalance(params.lines);
  if (!check.balanced) {
    throw new Error(
      `Jurnal tidak seimbang (Debit ${check.totalDebit} vs Kredit ${check.totalCredit}).`
    );
  }

  const supabase = await createClient();

  if (params.sourceId) {
    const { data: existing } = await supabase
      .from('journal_entries')
      .select('id')
      .eq('company_id', params.companyId)
      .eq('source_type', params.sourceType)
      .eq('source_id', params.sourceId)
      .maybeSingle();

    if (existing) {
      return false; // Already posted
    }
  }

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
    console.warn('[insertIdempotentJournal.entry]', entryErr?.message);
    return false;
  }

  const { error: lineErr } = await supabase.from('journal_lines').insert(
    params.lines.map((l) => ({
      journal_entry_id: entry.id,
      company_id: params.companyId,
      account_code: l.account_code,
      account_name: l.account_name,
      debit: l.debit,
      credit: l.credit,
      memo: l.memo || null,
    }))
  );

  if (lineErr) {
    console.warn('[insertIdempotentJournal.lines]', lineErr.message);
    return false;
  }
  return true;
}

/* Sinkronisasi 1-klik: menarik seluruh transaksi STT dan Pelunasan Invoice historis yang belum tercatat di GL lalu memposting jurnalnya secara idempoten sesuai Account Mapping. */
export async function syncExistingTransactionsToLedger(): Promise<{
  ok: boolean;
  createdCount: number;
  error?: string;
}> {
  const auth = await requireProFinanceManager();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  // Ensure COA 4-level & default mappings exist first
  await supabase.rpc('seed_default_coa', { target_company_id: companyId });
  await supabase.rpc('seed_default_account_mappings', {
    target_company_id: companyId,
  });

  const { map, coaNames } = await getCompanyMappingLookup(companyId);
  const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;

  let createdCount = 0;

  // 1. Sync all non-deleted Shipments (STT)
  const { data: shipments } = await supabase
    .from('shipments')
    .select(
      'id, receipt_number, booking_date, sender_name, destination_city, shipping_cost, packing_cost, insurance_cost, other_cost, total_bill, payment_type, payment_status'
    )
    .eq('company_id', companyId)
    .is('deleted_at', null)
    .order('booking_date', { ascending: true });

  for (const s of shipments || []) {
    const total = Number(s.total_bill || 0);
    if (total <= 0) continue;

    const freight = Number(s.shipping_cost || 0);
    const addon =
      Number(s.packing_cost || 0) +
      Number(s.insurance_cost || 0) +
      Number(s.other_cost || 0);

    const isCashPaid =
      s.payment_type === 'Cash' && s.payment_status === 'Paid';
    const debitCode = isCashPaid ? map.stt_cash_debit : map.stt_ar_debit;

    const lines: Array<{
      account_code: string;
      account_name: string;
      debit: number;
      credit: number;
    }> = [
      {
        account_code: debitCode,
        account_name: nameOf(debitCode),
        debit: total,
        credit: 0,
      },
    ];

    if (freight > 0) {
      lines.push({
        account_code: map.stt_freight_revenue,
        account_name: nameOf(map.stt_freight_revenue),
        debit: 0,
        credit: freight,
      });
    }
    if (addon > 0) {
      lines.push({
        account_code: map.stt_addon_revenue,
        account_name: nameOf(map.stt_addon_revenue),
        debit: 0,
        credit: addon,
      });
    }
    // Fallback if total > freight + addon
    const creditSum = freight + addon;
    if (Math.abs(total - creditSum) >= 0.01) {
      lines.push({
        account_code: map.stt_freight_revenue,
        account_name: nameOf(map.stt_freight_revenue),
        debit: 0,
        credit: Math.max(0, total - creditSum),
      });
    }

    const inserted = await insertIdempotentJournal({
      companyId,
      userId: auth.userId,
      entryDate: s.booking_date || new Date().toISOString().slice(0, 10),
      sourceType: 'STT',
      sourceId: s.id,
      description: `STT ${s.receipt_number} (${s.sender_name} → ${s.destination_city}) [${s.payment_type}]`,
      lines,
    });
    if (inserted) createdCount++;
  }

  // 2. Sync Invoice Payments (net of tax withholdings)
  const [{ data: invoices }, { data: taxes }] = await Promise.all([
    supabase
      .from('invoices')
      .select('id, invoice_number, invoice_date, paid_at, paid_amount, status')
      .eq('company_id', companyId)
      .neq('status', 'Cancelled'),
    supabase
      .from('tax_withholdings')
      .select('invoice_id, withheld_amount')
      .eq('company_id', companyId),
  ]);

  const taxByInvoice: Record<string, number> = {};
  for (const t of taxes || []) {
    taxByInvoice[t.invoice_id] =
      (taxByInvoice[t.invoice_id] || 0) + Number(t.withheld_amount || 0);
  }

  for (const inv of invoices || []) {
    const netCashPaid = Math.max(
      0,
      Number(inv.paid_amount || 0) - (taxByInvoice[inv.id] || 0)
    );
    if (netCashPaid <= 0) continue;

    const payDate = inv.paid_at
      ? inv.paid_at.slice(0, 10)
      : inv.invoice_date || new Date().toISOString().slice(0, 10);

    const inserted = await insertIdempotentJournal({
      companyId,
      userId: auth.userId,
      entryDate: payDate,
      sourceType: 'Payment',
      sourceId: inv.id,
      description: `Pelunasan Invoice ${inv.invoice_number}`,
      lines: [
        {
          account_code: map.invoice_payment_debit,
          account_name: nameOf(map.invoice_payment_debit),
          debit: netCashPaid,
          credit: 0,
        },
        {
          account_code: map.stt_ar_debit,
          account_name: nameOf(map.stt_ar_debit),
          debit: 0,
          credit: netCashPaid,
        },
      ],
    });
    if (inserted) createdCount++;
  }

  revalidatePath('/pro/finance/reports');
  revalidatePath('/pro/accounting/ledger');
  return { ok: true, createdCount };
}

/* Mencatat Jurnal Memorial / Penyesuaian manual multi-baris (misal setoran modal awal, penyusutan, koreksi) dengan validasi wajib balance Debit == Kredit. */
export async function createMemorialJournal(payload: {
  entry_date: string;
  description: string;
  lines: Array<{
    account_code: string;
    debit: number;
    credit: number;
    memo?: string;
  }>;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProFinanceManager();
  const { coaNames } = await getCompanyMappingLookup(auth.activeCompanyId);

  const validLines = payload.lines
    .filter((l) => l.account_code && (Number(l.debit) > 0 || Number(l.credit) > 0))
    .map((l) => ({
      account_code: l.account_code,
      account_name: coaNames[l.account_code] || `Akun ${l.account_code}`,
      debit: Math.max(0, Number(l.debit) || 0),
      credit: Math.max(0, Number(l.credit) || 0),
      memo: l.memo,
    }));

  const check = validateJournalBalance(validLines);
  if (!check.balanced) {
    return {
      ok: false,
      error: `Jurnal Memorial harus seimbang (Debit: Rp ${check.totalDebit.toLocaleString('id-ID')} vs Kredit: Rp ${check.totalCredit.toLocaleString('id-ID')}).`,
    };
  }

  if (!payload.description.trim()) {
    return { ok: false, error: 'Keterangan jurnal wajib diisi.' };
  }

  await insertIdempotentJournal({
    companyId: auth.activeCompanyId,
    userId: auth.userId,
    entryDate: payload.entry_date || new Date().toISOString().slice(0, 10),
    sourceType: 'Memorial',
    sourceId: null,
    description: payload.description.trim(),
    lines: validLines,
  });

  revalidatePath('/pro/accounting/ledger');
  revalidatePath('/pro/finance/reports');
  return { ok: true };
}

export interface AuditLedgerRow extends LedgerMovementWithBalance {
  beginningBalance: number;
  contraAccounts: string;
}

export interface LedgerPageBundle {
  postableAccounts: ChartOfAccount[];
  selectedAccount: ChartOfAccount | null;
  openingBalance: number;
  ledgerMovements: AuditLedgerRow[];
  ledgerSummary: { totalDebit: number; totalCredit: number; closingBalance: number };
  journals: JournalEntry[];
  filters: { dateFrom: string; dateTo: string; search: string };
  canManageFinance: boolean;
}

/* Menyusun data Buku Besar (General Ledger) per akun lengkap dengan Saldo Awal carry-forward sebelum dateFrom, kolom Akun Lawan, saldo berjalan, serta Jurnal Umum kronologis. */
export async function getLedgerPageData(options?: {
  accountCode?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}): Promise<LedgerPageBundle> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const dateFrom = options?.dateFrom?.trim() || '';
  const dateTo = options?.dateTo?.trim() || '';
  const search = options?.search?.trim() || '';

  const { accounts } = await getCoaAndMappings();
  const postableAccounts = accounts.filter(
    (a) => a.is_postable !== false && (a.level === 4 || a.code.length >= 4)
  );

  const selectedAccount =
    postableAccounts.find((a) => a.code === options?.accountCode) ||
    postableAccounts[0] ||
    null;

  const { data: journalData } = await supabase
    .from('journal_entries')
    .select('*, lines:journal_lines(*)')
    .eq('company_id', auth.activeCompanyId)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(300);

  const journals = (journalData || []) as unknown as JournalEntry[];

  let openingBalance = 0;
  let ledgerMovements: AuditLedgerRow[] = [];
  let ledgerSummary = { totalDebit: 0, totalCredit: 0, closingBalance: 0 };

  if (selectedAccount) {
    const chronological = [...journals].reverse();
    const allForAccount = chronological.flatMap((j) => {
      const allLines = j.lines || [];
      return allLines
        .filter((l) => l.account_code === selectedAccount.code)
        .map((l) => {
          const contra = Array.from(
            new Set(
              allLines
                .filter((other) => other.account_code !== selectedAccount.code)
                .map((other) => other.account_code)
            )
          ).join(', ');
          return {
            id: l.id,
            entryDate: j.entry_date,
            entryNumber: j.entry_number,
            sourceType: j.source_type,
            description: j.description,
            contraAccounts: contra || '-',
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
          };
        });
    });

    // Compute accurate Opening Balance from movements strictly BEFORE dateFrom
    if (dateFrom) {
      const prePeriod = allForAccount.filter((m) => m.entryDate < dateFrom);
      openingBalance = computeLedgerRunningBalance(
        prePeriod,
        selectedAccount.normal_balance,
        0
      ).closingBalance;
    }

    const inPeriod = allForAccount.filter((m) => {
      if (dateFrom && m.entryDate < dateFrom) return false;
      if (dateTo && m.entryDate > dateTo) return false;
      if (search) {
        const q = search.toLowerCase();
        const hit =
          m.description.toLowerCase().includes(q) ||
          m.entryNumber.toLowerCase().includes(q) ||
          m.contraAccounts.toLowerCase().includes(q) ||
          m.sourceType.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const computed = computeLedgerRunningBalance(
      inPeriod,
      selectedAccount.normal_balance,
      openingBalance
    );

    let prevBal = openingBalance;
    ledgerMovements = computed.rows.map((r, idx) => {
      const row: AuditLedgerRow = {
        ...r,
        beginningBalance: prevBal,
        contraAccounts: inPeriod[idx]?.contraAccounts || '-',
      };
      prevBal = r.runningBalance;
      return row;
    });

    ledgerSummary = {
      totalDebit: computed.totalDebit,
      totalCredit: computed.totalCredit,
      closingBalance: computed.closingBalance,
    };
  }

  return {
    postableAccounts,
    selectedAccount,
    openingBalance,
    ledgerMovements,
    ledgerSummary,
    journals,
    filters: { dateFrom, dateTo, search },
    canManageFinance: auth.canManageInvoices,
  };
}
