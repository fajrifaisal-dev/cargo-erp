export interface CreditLimitCheck {
  creditLimit: number;
  currentUnpaid: number;
  newBill: number;
  remainingBefore: number;
  projectedBalance: number;
  exceeded: boolean;
}

/* Mengevaluasi apakah total piutang belum lunas ditambah tagihan STT baru melebihi plafon kredit (credit_limit) member. Jika limit = 0, dianggap tanpa batas (unlimited). */
export function evaluateMemberCreditLimit(
  creditLimit: number,
  currentUnpaid: number,
  newBill: number
): CreditLimitCheck {
  const limit = Math.max(0, Number(creditLimit) || 0);
  const unpaid = Math.max(0, Number(currentUnpaid) || 0);
  const bill = Math.max(0, Number(newBill) || 0);
  const remainingBefore = limit - unpaid;
  const projectedBalance = unpaid + bill;
  const exceeded = limit > 0 && projectedBalance > limit;

  return {
    creditLimit: limit,
    currentUnpaid: unpaid,
    newBill: bill,
    remainingBefore,
    projectedBalance,
    exceeded,
  };
}

export interface ManifestMarginResult {
  totalRevenue: number;
  totalHpp: number;
  grossProfit: number;
  marginPercent: number;
}

/* Menghitung Laba Kotor (Gross Profit = Omset - HPP) dan persentase Gross Margin per Manifest dengan pembulatan 1 desimal. */
export function calculateManifestMargin(
  totalRevenue: number,
  totalHpp: number
): ManifestMarginResult {
  const rev = Math.max(0, Number(totalRevenue) || 0);
  const hpp = Math.max(0, Number(totalHpp) || 0);
  const grossProfit = rev - hpp;
  const marginPercent = rev > 0 ? Math.round((grossProfit / rev) * 1000) / 10 : 0;

  return {
    totalRevenue: rev,
    totalHpp: hpp,
    grossProfit,
    marginPercent,
  };
}

export type AgingBucketKey = 'current' | '1_30' | '31_60' | '61_90' | 'over_90';

/* Mengklasifikasikan umur piutang invoice ke dalam 5 bucket (current, 1-30, 31-60, 61-90, >90 hari) berdasarkan selisih hari UTC terhadap tanggal jatuh tempo. */
export function classifyAgingBucket(
  dueDateStr: string | null | undefined,
  referenceDate: Date = new Date()
): { bucket: AgingBucketKey; overdueDays: number } {
  if (!dueDateStr) {
    return { bucket: 'current', overdueDays: 0 };
  }
  const due = new Date(dueDateStr);
  if (Number.isNaN(due.getTime())) {
    return { bucket: 'current', overdueDays: 0 };
  }
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const dueUtc = Date.UTC(due.getFullYear(), due.getMonth(), due.getDate());
  const overdueDays = Math.floor((refUtc - dueUtc) / (1000 * 60 * 60 * 24));

  if (overdueDays <= 0) return { bucket: 'current', overdueDays: 0 };
  if (overdueDays <= 30) return { bucket: '1_30', overdueDays };
  if (overdueDays <= 60) return { bucket: '31_60', overdueDays };
  if (overdueDays <= 90) return { bucket: '61_90', overdueDays };
  return { bucket: 'over_90', overdueDays };
}

/* Memvalidasi prinsip Double-Entry Accounting: minimal 2 baris akun, total Debit > 0, dan selisih Debit vs Kredit < 0.01 (seimbang). */
export function validateJournalBalance(
  lines: Array<{ debit: number; credit: number }>
): { balanced: boolean; totalDebit: number; totalCredit: number; diff: number } {
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines) {
    totalDebit += Number(line.debit) || 0;
    totalCredit += Number(line.credit) || 0;
  }
  const diff = Math.round((totalDebit - totalCredit) * 100) / 100;
  return {
    balanced: lines.length >= 2 && totalDebit > 0 && Math.abs(diff) < 0.01,
    totalDebit: Math.round(totalDebit * 100) / 100,
    totalCredit: Math.round(totalCredit * 100) / 100,
    diff,
  };
}

export interface ProfitAndLossSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMarginPct: number;
  operatingExpenses: number;
  netProfit: number;
  netMarginPct: number;
}

/* Menghitung ringkasan Laba Rugi (P&L) logistik: memisahkan Biaya Langsung HPP (COGS) untuk Gross Profit, lalu dikurangi Beban Kantor (OpEx) untuk Net Profit. */
export function computeProfitAndLoss(
  revenue: number,
  cogs: number,
  operatingExpenses: number
): ProfitAndLossSummary {
  const rev = Number(revenue) || 0;
  const hpp = Number(cogs) || 0;
  const opex = Number(operatingExpenses) || 0;
  const grossProfit = rev - hpp;
  const netProfit = grossProfit - opex;
  const grossMarginPct = rev > 0 ? Math.round((grossProfit / rev) * 1000) / 10 : 0;
  const netMarginPct = rev > 0 ? Math.round((netProfit / rev) * 1000) / 10 : 0;

  return {
    revenue: rev,
    cogs: hpp,
    grossProfit,
    grossMarginPct,
    operatingExpenses: opex,
    netProfit,
    netMarginPct,
  };
}

export interface LedgerMovementInput {
  id: string;
  entryDate: string;
  entryNumber: string;
  sourceType: string;
  description: string;
  debit: number;
  credit: number;
}

export interface LedgerMovementWithBalance extends LedgerMovementInput {
  runningBalance: number;
}

/* Menghitung saldo berjalan (running balance) Buku Besar per akun secara kronologis: akun saldo normal Debit (+Debit - Kredit), akun Kredit (+Kredit - Debit). */
export function computeLedgerRunningBalance(
  movements: LedgerMovementInput[],
  normalBalance: 'Debit' | 'Credit',
  openingBalance = 0
): {
  rows: LedgerMovementWithBalance[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
} {
  let balance = openingBalance;
  let totalDebit = 0;
  let totalCredit = 0;

  const rows: LedgerMovementWithBalance[] = movements.map((m) => {
    const d = Number(m.debit) || 0;
    const c = Number(m.credit) || 0;
    totalDebit += d;
    totalCredit += c;
    balance += normalBalance === 'Debit' ? d - c : c - d;
    return {
      ...m,
      debit: d,
      credit: c,
      runningBalance: Math.round(balance * 100) / 100,
    };
  });

  return {
    rows,
    totalDebit: Math.round(totalDebit * 100) / 100,
    totalCredit: Math.round(totalCredit * 100) / 100,
    closingBalance: Math.round(balance * 100) / 100,
  };
}

/* Mengagregasi seluruh baris jurnal (journal_lines) menjadi saldo bersih per kode akun COA sesuai posisi saldo normal masing-masing akun. */
export function aggregateAccountBalances(
  lines: Array<{ account_code: string; debit: number; credit: number }>,
  normalBalanceMap: Record<string, 'Debit' | 'Credit'>
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const line of lines) {
    const code = line.account_code;
    const normal = normalBalanceMap[code] || 'Debit';
    const delta =
      normal === 'Debit'
        ? (Number(line.debit) || 0) - (Number(line.credit) || 0)
        : (Number(line.credit) || 0) - (Number(line.debit) || 0);
    result[code] = Math.round(((result[code] || 0) + delta) * 100) / 100;
  }
  return result;
}
