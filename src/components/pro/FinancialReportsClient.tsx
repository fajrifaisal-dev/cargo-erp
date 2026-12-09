'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen,
  Lock,
  CheckCircle2,
  Printer,
  Loader2,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  AccountBalanceLine,
  closeAccountingPeriod,
  FinancialReportBundle,
} from '@/app/actions/pro-finance';
import { syncExistingTransactionsToLedger } from '@/app/actions/pro-accounting';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatRupiah } from '@/lib/utils';

type TabKey = 'pnl' | 'balance' | 'cashflow' | 'closing';

/* Baris akun Laporan Keuangan yang dapat diklik untuk drill-down langsung ke Buku Besar (/pro/accounting/ledger?tab=ledger&account=KODE). */
function ClickableAccountRow({
  account,
  isNegativeDisplay = false,
}: {
  account: AccountBalanceLine;
  isNegativeDisplay?: boolean;
}) {
  return (
    <Link
      href={`/pro/accounting/ledger?tab=ledger&account=${encodeURIComponent(account.code)}`}
      title={`Klik untuk buka Buku Besar [${account.code}] ${account.name}`}
      className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded hover:bg-indigo-50/70 transition-colors group"
    >
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
          {account.code}
        </span>
        <span className="text-slate-800 group-hover:text-indigo-700 font-medium truncate">
          {account.name}
        </span>
        <ExternalLink className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-100 flex-shrink-0" />
      </span>
      <span
        className={`font-mono font-semibold whitespace-nowrap ${
          isNegativeDisplay && account.amount > 0
            ? 'text-rose-700'
            : 'text-gray-900'
        }`}
      >
        {isNegativeDisplay && account.amount > 0
          ? `(${formatRupiah(account.amount)})`
          : formatRupiah(account.amount)}
      </span>
    </Link>
  );
}

/* Mengelompokkan akun Level 4 di Neraca berdasarkan induk Level 3 sekaligus menghitung subtotal tiap kelompok. */
function groupByParent(items: AccountBalanceLine[]) {
  const map = new Map<
    string,
    { parentCode: string; parentName: string; items: AccountBalanceLine[]; subtotal: number }
  >();
  for (const item of items) {
    const key = item.parent_code || 'OTHER';
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      existing.subtotal += item.amount;
    } else {
      map.set(key, {
        parentCode: item.parent_code || '-',
        parentName: item.parent_name || 'Lainnya',
        items: [item],
        subtotal: item.amount,
      });
    }
  }
  return Array.from(map.values());
}

export function FinancialReportsClient({
  bundle,
  initialTab = 'pnl',
}: {
  bundle: FinancialReportBundle;
  initialTab?: TabKey;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [dateFrom, setDateFrom] = useState(bundle.filters.dateFrom || '');
  const [dateTo, setDateTo] = useState(bundle.filters.dateTo || '');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const applyDateFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set('tab', activeTab);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    router.push(`/pro/finance/reports?${params.toString()}`);
  };

  const resetDateFilter = () => {
    setDateFrom('');
    setDateTo('');
    router.push(`/pro/finance/reports?tab=${activeTab}`);
  };

  const assetGroups = groupByParent(bundle.balanceSheet.assetAccounts);
  const liabilityGroups = groupByParent(bundle.balanceSheet.liabilityAccounts);
  const equityGroups = groupByParent(bundle.balanceSheet.equityAccounts);
  const [closeYear, setCloseYear] = useState(new Date().getFullYear());
  const [closeMonth, setCloseMonth] = useState(new Date().getMonth() + 1);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const handleSyncLegacy = () => {
    setStatusMsg(null);
    startTransition(async () => {
      const res = await syncExistingTransactionsToLedger();
      if (!res.ok) {
        setStatusMsg(res.error || 'Gagal menyinkronkan jurnal.');
        return;
      }
      setStatusMsg(
        res.createdCount > 0
          ? `Berhasil menyinkronkan ${res.createdCount} transaksi lama ke Jurnal Double-Entry! Laporan Laba Rugi, Neraca, & Buku Besar kini 100% sinkron.`
          : 'Semua transaksi sudah tersinkronisasi di Jurnal Double-Entry (tidak ada duplikasi).'
      );
      router.refresh();
    });
  };

  const handleClosePeriod = () => {
    setConfirmCloseOpen(true);
  };

  const executeClosePeriod = () => {
    startTransition(async () => {
      const res = await closeAccountingPeriod(
        closeYear,
        closeMonth,
        bundle.pnl.netProfit
      );
      setConfirmCloseOpen(false);
      if (!res.ok) {
        setStatusMsg(res.error || 'Gagal menutup buku.');
        return;
      }
      setStatusMsg(
        `Tutup buku periode ${closeMonth}/${closeYear} berhasil disimpan.`
      );
      router.refresh();
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <BookOpen className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Laporan Keuangan (Single Source of Truth — Double-Entry GL)
            </h1>
            {bundle.balanceSheet.isBalanced ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                <CheckCircle2 className="w-3 h-3" />
                BALANCE
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-extrabold">
                <AlertTriangle className="w-3 h-3" />
                UNBALANCED
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Seluruh angka berasal dari <strong>{bundle.journalCount} entri Jurnal Double-Entry</strong>. Klik baris akun mana saja untuk membuka detail Buku Besar &amp; Saldo Berjalan.
          </p>
        </div>

        <div className="no-print flex items-center gap-2 flex-wrap">
          {bundle.canManageFinance && (
            <button
              type="button"
              onClick={handleSyncLegacy}
              disabled={isPending}
              className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Sinkronkan Jurnal Data Lama
            </button>
          )}
          <Link
            href="/pro/accounting/ledger"
            className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-indigo-700 inline-flex items-center gap-1.5"
          >
            Buka Buku Besar
            <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {bundle.journalCount === 0 && bundle.canManageFinance && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            <strong>Jurnal Double-Entry masih kosong.</strong> Klik tombol{' '}
            <strong>&quot;Sinkronkan Jurnal Data Lama&quot;</strong> di kanan atas agar seluruh STT &amp; Pembayaran Invoice yang sudah ada otomatis masuk ke Jurnal, Buku Besar, Neraca, dan Laba Rugi.
          </span>
        </div>
      )}

      {/* Tabs + Date Range Filter */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['pnl', 'Laba Rugi (P&L)'],
              ['balance', 'Neraca (Balance Sheet)'],
              ['cashflow', 'Arus Kas (Cash Flow)'],
              ['closing', 'Tutup Buku'],
            ] as Array<[TabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 h-8 rounded-md text-xs font-bold transition-colors ${
                activeTab === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={applyDateFilter} className="flex items-center gap-1.5 flex-wrap">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Dari Tanggal"
            className="h-8 px-2 text-xs border border-slate-300 rounded-md bg-white"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Sampai Tanggal"
            className="h-8 px-2 text-xs border border-slate-300 rounded-md bg-white"
          />
          <button
            type="submit"
            className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            Terapkan
          </button>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={resetDateFilter}
              title="Reset Periode"
              className="h-8 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {statusMsg}
        </div>
      )}

      {/* TAB 1: LABA RUGI */}
      {activeTab === 'pnl' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider">
              Laporan Laba Rugi (Profit &amp; Loss) — Klik Akun untuk Drill-Down
            </span>
            <span className="text-[11px] text-amber-300 font-mono">
              Gross: {bundle.pnl.grossMarginPct}% • Net: {bundle.pnl.netMarginPct}%
            </span>
          </div>
          <div className="p-4 space-y-4 text-xs">
            {/* 1. Pendapatan */}
            <div>
              <div className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-2 uppercase text-[11px]">
                [4] Pendapatan Usaha (Revenue)
              </div>
              <div className="space-y-0.5 pl-2">
                {bundle.revenueAccounts.map((acc) => (
                  <ClickableAccountRow key={acc.code} account={acc} />
                ))}
                <div className="flex justify-between font-bold text-gray-900 border-t border-slate-200 pt-2 mt-1">
                  <span>TOTAL PENDAPATAN</span>
                  <span className="font-mono">{formatRupiah(bundle.pnl.revenue)}</span>
                </div>
              </div>
            </div>

            {/* 2. Biaya Langsung HPP */}
            <div>
              <div className="font-bold text-rose-800 border-b border-slate-200 pb-1 mb-2 uppercase text-[11px]">
                [5] Biaya Langsung / HPP Manifest (COGS)
              </div>
              <div className="space-y-0.5 pl-2">
                {bundle.cogsAccounts.map((acc) => (
                  <ClickableAccountRow
                    key={acc.code}
                    account={acc}
                    isNegativeDisplay
                  />
                ))}
                <div className="flex justify-between font-bold text-rose-800 border-t border-slate-200 pt-2 mt-1">
                  <span>TOTAL BIAYA LANGSUNG (HPP)</span>
                  <span className="font-mono">({formatRupiah(bundle.pnl.cogs)})</span>
                </div>
              </div>
            </div>

            {/* Laba Kotor */}
            <div className="p-3 rounded-md bg-slate-100 border border-slate-200 flex justify-between items-center font-extrabold text-gray-900">
              <span>LABA KOTOR (GROSS PROFIT — Margin {bundle.pnl.grossMarginPct}%)</span>
              <span className="font-mono text-sm">
                {formatRupiah(bundle.pnl.grossProfit)}
              </span>
            </div>

            {/* 3. Beban Operasional */}
            <div>
              <div className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-2 uppercase text-[11px]">
                [6] Beban Operasional Kantor (OpEx)
              </div>
              <div className="space-y-0.5 pl-2">
                {bundle.expenseAccounts.map((acc) => (
                  <ClickableAccountRow
                    key={acc.code}
                    account={acc}
                    isNegativeDisplay
                  />
                ))}
                <div className="flex justify-between font-bold text-rose-800 border-t border-slate-200 pt-2 mt-1">
                  <span>TOTAL BEBAN OPERASIONAL</span>
                  <span className="font-mono">
                    ({formatRupiah(bundle.pnl.operatingExpenses)})
                  </span>
                </div>
              </div>
            </div>

            {/* Laba Bersih */}
            <div
              className={`p-3.5 rounded-md border flex justify-between items-center font-extrabold text-sm ${
                bundle.pnl.netProfit >= 0
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <span>LABA BERSIH (NET PROFIT)</span>
              <span className="font-mono text-base">
                {formatRupiah(bundle.pnl.netProfit)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NERACA (GROUPED BY LEVEL 3 + SUBTOTALS) */}
      {activeTab === 'balance' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* AKTIVA */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 text-white font-bold uppercase text-[11px] flex justify-between">
              <span>[1] ASET (AKTIVA)</span>
              <span className="text-[10px] text-slate-300 font-normal">
                Klik akun untuk Buku Besar
              </span>
            </div>
            <div className="p-4 space-y-3">
              {assetGroups.map((grp) => (
                <div key={grp.parentCode} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-700 border-b border-slate-200 pb-1">
                    <span>
                      [{grp.parentCode}] {grp.parentName}
                    </span>
                    <span className="font-mono text-slate-900">
                      {formatRupiah(grp.subtotal)}
                    </span>
                  </div>
                  <div className="pl-2">
                    {grp.items.map((acc) => (
                      <ClickableAccountRow key={acc.code} account={acc} />
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex justify-between font-extrabold text-gray-900 border-t-2 border-slate-300 pt-2.5 mt-3">
                <span>TOTAL ASET (AKTIVA)</span>
                <span className="font-mono">
                  {formatRupiah(bundle.balanceSheet.totalAssets)}
                </span>
              </div>
            </div>
          </div>

          {/* PASIVA */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 text-white font-bold uppercase text-[11px] flex justify-between">
              <span>[2 &amp; 3] KEWAJIBAN &amp; EKUITAS (PASIVA)</span>
              <span className="text-[10px] text-slate-300 font-normal">
                Klik akun untuk Buku Besar
              </span>
            </div>
            <div className="p-4 space-y-3">
              {liabilityGroups.map((grp) => (
                <div key={grp.parentCode} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-700 border-b border-slate-200 pb-1">
                    <span>
                      [{grp.parentCode}] {grp.parentName}
                    </span>
                    <span className="font-mono text-rose-700">
                      {formatRupiah(grp.subtotal)}
                    </span>
                  </div>
                  <div className="pl-2">
                    {grp.items.map((acc) => (
                      <ClickableAccountRow key={acc.code} account={acc} />
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex justify-between font-bold border-t border-slate-200 pt-1.5">
                <span>Total Kewajiban</span>
                <span className="font-mono">
                  {formatRupiah(bundle.balanceSheet.totalLiabilities)}
                </span>
              </div>

              {equityGroups.map((grp) => (
                <div key={grp.parentCode} className="space-y-0.5 pt-1">
                  <div className="flex justify-between text-[11px] font-bold text-slate-700 border-b border-slate-200 pb-1">
                    <span>
                      [{grp.parentCode}] {grp.parentName}
                    </span>
                    <span className="font-mono text-slate-900">
                      {formatRupiah(grp.subtotal)}
                    </span>
                  </div>
                  <div className="pl-2">
                    {grp.items.map((acc) => (
                      <ClickableAccountRow key={acc.code} account={acc} />
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded bg-emerald-50/70">
                <span className="font-semibold text-emerald-900">
                  Laba Tahun Berjalan (Otomatis dari Laba Rugi)
                </span>
                <span className="font-mono font-bold text-emerald-800">
                  {formatRupiah(bundle.balanceSheet.currentPeriodProfit)}
                </span>
              </div>

              <div className="flex justify-between font-extrabold text-gray-900 border-t-2 border-slate-300 pt-2.5 mt-3">
                <span>TOTAL KEWAJIBAN &amp; EKUITAS (PASIVA)</span>
                <span className="font-mono">
                  {formatRupiah(bundle.balanceSheet.totalLiabilitiesAndEquity)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ARUS KAS */}
      {activeTab === 'cashflow' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden text-xs">
          <div className="px-4 py-2.5 bg-slate-900 text-white font-bold uppercase text-[11px]">
            Laporan Arus Kas (Berdasarkan Mutasi Akun Kas &amp; Bank di GL)
          </div>
          <div className="p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Total Kas &amp; Bank Masuk (Debit Akun Kas/Bank)</span>
                <span className="font-mono font-semibold text-emerald-700">
                  + {formatRupiah(bundle.cashFlow.totalCashIn)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Kas &amp; Bank Keluar (Kredit Akun Kas/Bank)</span>
                <span className="font-mono font-semibold text-rose-700">
                  - {formatRupiah(bundle.cashFlow.totalCashOut)}
                </span>
              </div>
              <div className="flex justify-between font-extrabold text-sm text-gray-900 border-t-2 border-slate-300 pt-2">
                <span>SALDO KAS &amp; BANK BERSIH</span>
                <span className="font-mono">
                  {formatRupiah(bundle.cashFlow.netCashFlow)}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <div className="text-[11px] font-bold text-slate-600 uppercase mb-1.5">
                Rincian Saldo per Akun Kas / Bank (Klik untuk Buku Besar)
              </div>
              {bundle.cashFlow.cashAccounts.map((acc) => (
                <ClickableAccountRow key={acc.code} account={acc} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TUTUP BUKU */}
      {activeTab === 'closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {bundle.canManageFinance && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs font-bold text-gray-900 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                Tutup Buku Periode
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Bulan
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={closeMonth}
                    onChange={(e) => setCloseMonth(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tahun
                  </label>
                  <input
                    type="number"
                    min={2024}
                    max={2035}
                    value={closeYear}
                    onChange={(e) => setCloseYear(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-xs flex justify-between">
                <span className="text-slate-600">Laba Bersih Tercatat:</span>
                <span className="font-mono font-bold text-gray-900">
                  {formatRupiah(bundle.pnl.netProfit)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClosePeriod}
                disabled={isPending}
                className="w-full h-8 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Kunci &amp; Tutup Buku
              </button>
            </div>
          )}

          <div
            className={`${
              bundle.canManageFinance ? 'lg:col-span-2' : 'lg:col-span-3'
            } bg-white border border-slate-200 rounded-lg overflow-hidden`}
          >
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-gray-900">
              Riwayat Tutup Buku Periode ({bundle.periods.length})
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {bundle.periods.length === 0 ? (
                <div className="p-6 text-center text-slate-400">
                  Belum ada periode yang ditutup.
                </div>
              ) : (
                bundle.periods.map((p) => (
                  <div
                    key={p.id}
                    className="px-4 py-2.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span className="font-mono font-bold text-gray-900">
                        Periode {String(p.period_month).padStart(2, '0')}/
                        {p.period_year}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        CLOSED
                      </span>
                    </div>
                    <div className="font-mono font-bold text-gray-900">
                      Laba Bersih: {formatRupiah(p.net_profit)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmCloseOpen}
        title={`Tutup Buku Periode ${String(closeMonth).padStart(2, '0')}/${closeYear}?`}
        description={`Saldo Laba Bersih sebesar ${formatRupiah(bundle.pnl.netProfit)} akan dicatat sebagai snapshot penutupan buku periode ini.`}
        confirmLabel="Ya, Kunci & Tutup Buku"
        variant="primary"
        loading={isPending}
        onConfirm={executeClosePeriod}
        onCancel={() => setConfirmCloseOpen(false)}
      />
    </div>
  );
}
