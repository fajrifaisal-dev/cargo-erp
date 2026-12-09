'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { createCashTransaction } from '@/app/actions/pro-finance';
import { CashTransaction, ChartOfAccount } from '@/types/database';
import { SearchableAccountSelect } from '@/components/pro/SearchableAccountSelect';
import { TablePagination } from '@/components/ui/TablePagination';
import { formatDateIndo, formatRupiah } from '@/lib/utils';

interface CashbookClientProps {
  transactions: CashTransaction[];
  accounts: ChartOfAccount[];
  canManageFinance: boolean;
}

/* Komponen UI Buku Kas/Bank & Beban Operasional Kantor (/pro/finance/cashbook). Memanggil Server Action createCashTransaction dari @/app/actions/pro-finance; akun beban dibatasi ketat hanya Level 4 Expense (6xxx). */
export function CashbookClient({
  transactions,
  accounts,
  canManageFinance,
}: CashbookClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters & Pagination
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CashOut' | 'CashIn'>('ALL');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Strictly Level 4 & Active postable accounts (NEVER Level 1-3 headers!)
  const postableActive = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.is_active &&
          a.is_postable !== false &&
          (a.level === 4 || a.code.length >= 4)
      ),
    [accounts]
  );

  const cashAccounts = useMemo(
    () => postableActive.filter((a) => a.is_cash_bank),
    [postableActive]
  );
  // Strictly Operating Expense (6xxx) for CashOut so HPP (5xxx) stays in Manifest!
  const expenseAccounts = useMemo(
    () => postableActive.filter((a) => a.account_type === 'Expense'),
    [postableActive]
  );
  const incomeAccounts = useMemo(
    () =>
      postableActive.filter(
        (a) =>
          a.account_type === 'Revenue' ||
          a.account_type === 'Equity' ||
          a.account_type === 'Liability'
      ),
    [postableActive]
  );

  // Modal state
  const [modalType, setModalType] = useState<'CashOut' | 'CashIn' | null>(null);
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [cashAccountCode, setCashAccountCode] = useState(
    cashAccounts[0]?.code || '1102'
  );
  const [contraCode, setContraCode] = useState(
    expenseAccounts[0]?.code || '6101'
  );
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');

  const openModal = (type: 'CashOut' | 'CashIn') => {
    setErrorMsg(null);
    setModalType(type);
    setCashAccountCode(cashAccounts[0]?.code || '1102');
    setContraCode(
      type === 'CashOut'
        ? expenseAccounts[0]?.code || '6101'
        : incomeAccounts[0]?.code || '3101'
    );
    setReferenceNumber('');
    setDescription('');
    setAmount('');
  };

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (typeFilter !== 'ALL' && t.transaction_type !== typeFilter) return false;
      if (dateFrom && t.transaction_date < dateFrom) return false;
      if (dateTo && t.transaction_date > dateTo) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.contra_account_code.toLowerCase().includes(q) ||
          (t.reference_number || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, dateFrom, dateTo, search]);

  const totalIn = filteredTx
    .filter((t) => t.transaction_type === 'CashIn')
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalOut = filteredTx
    .filter((t) => t.transaction_type === 'CashOut')
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const paginatedTx = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredTx.slice(start, start + pageSize);
  }, [filteredTx, page, pageSize]);

  /* Memanggil Server Action createCashTransaction (POST -> cash_transactions + auto-posting Jurnal Double-Entry Kas/Bank). */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalType) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await createCashTransaction({
        transaction_date: txDate,
        transaction_type: modalType,
        cash_account_code: cashAccountCode,
        contra_account_code: contraCode,
        reference_number: referenceNumber,
        description,
        amount: Number(amount || 0),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mencatat transaksi kas.');
        return;
      }
      setModalType(null);
      setSuccessMsg(
        'Transaksi Kas/Bank berhasil dicatat & otomatis masuk Jurnal Double-Entry.'
      );
      router.refresh();
    });
  };

  const selectableContra =
    modalType === 'CashOut' ? expenseAccounts : incomeAccounts;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Kas / Bank &amp; Beban Operasional Kantor (OpEx)
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              PRO 4
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Catat beban rutin kantor (Gaji, Sewa Gudang, Listrik, Internet, ATK) &amp; kas masuk non-STT. Biaya langsung kapal/truk dicatat terpisah melalui HPP Manifest.
          </p>
        </div>

        {canManageFinance && (
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => openModal('CashOut')}
              className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <ArrowUpRight className="w-4 h-4" />
              Kas Keluar (Beban)
            </button>
            <button
              type="button"
              onClick={() => openModal('CashIn')}
              className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <ArrowDownLeft className="w-4 h-4" />
              Kas Masuk
            </button>
          </div>
        )}
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Total Kas Masuk Non-STT
          </div>
          <div className="text-base font-extrabold font-mono text-emerald-700 mt-1">
            {formatRupiah(totalIn)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Total Beban Operasional (Kas Keluar)
          </div>
          <div className="text-base font-extrabold font-mono text-rose-700 mt-1">
            {formatRupiah(totalOut)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Selisih Kas Buku Non-STT
          </div>
          <div className="text-base font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(totalIn - totalOut)}
          </div>
        </div>
      </div>

      {errorMsg && !modalType && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {/* Full-Width Table with Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-gray-900">
            Buku Kas / Bank &amp; Beban Operasional ({filteredTx.length} transaksi)
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'ALL' | 'CashOut' | 'CashIn');
                setPage(1);
              }}
              className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="CashOut">Kas Keluar (Beban)</option>
              <option value="CashIn">Kas Masuk</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-slate-300 rounded-md"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari keterangan / akun..."
                className="h-8 pl-8 pr-2 text-xs border border-slate-300 rounded-md w-44"
              />
            </div>
          </div>
        </div>

        <div className="max-h-[560px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-900 text-white sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 text-left font-bold">Tanggal</th>
                <th className="px-3 py-2.5 text-left font-bold">Tipe</th>
                <th className="px-3 py-2.5 text-left font-bold">Akun Kas/Bank</th>
                <th className="px-3 py-2.5 text-left font-bold">Akun Lawan / Kategori</th>
                <th className="px-3 py-2.5 text-left font-bold">Keterangan</th>
                <th className="px-3 py-2.5 text-right font-bold">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedTx.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Belum ada transaksi kas/bank non-STT. Klik tombol &quot;Kas Keluar (Beban)&quot; atau &quot;Kas Masuk&quot; di kanan atas.
                  </td>
                </tr>
              ) : (
                paginatedTx.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      {formatDateIndo(t.transaction_date)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          t.transaction_type === 'CashIn'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {t.transaction_type === 'CashIn'
                          ? 'Kas Masuk'
                          : 'Kas Keluar'}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600">
                      [{t.cash_account_code}]
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-[10px] text-slate-500 mr-1">
                        [{t.contra_account_code}]
                      </span>
                      <span className="font-semibold text-gray-900">
                        {t.category}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {t.description}
                      {t.reference_number && (
                        <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                          (Ref: {t.reference_number})
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono font-bold whitespace-nowrap ${
                        t.transaction_type === 'CashIn'
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {t.transaction_type === 'CashIn' ? '+' : '-'}{' '}
                      {formatRupiah(t.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          pageSize={pageSize}
          totalItems={filteredTx.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* MODAL INPUT KAS/BANK (PORTALED TO BODY) */}
      {modalType &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => !isPending && setModalType(null)}
          >
            <div
              className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`px-5 py-3.5 text-white flex items-center justify-between ${
                  modalType === 'CashOut' ? 'bg-rose-700' : 'bg-emerald-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  {modalType === 'CashOut' ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownLeft className="w-4 h-4" />
                  )}
                  <h2 className="text-xs font-extrabold uppercase tracking-wider">
                    {modalType === 'CashOut'
                      ? 'Input Kas Keluar (Beban Kantor)'
                      : 'Input Kas Masuk Non-STT'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isPending}
                  className="p-1 rounded text-white/80 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tanggal Transaksi
                    </label>
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      No. Referensi
                    </label>
                    <input
                      type="text"
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                      placeholder="Opsional"
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Akun Kas / Bank (Level 4) *
                  </label>
                  <SearchableAccountSelect
                    accounts={cashAccounts}
                    value={cashAccountCode}
                    onChange={setCashAccountCode}
                    placeholder="Pilih Kas Besar / Bank..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {modalType === 'CashOut'
                      ? 'Akun Beban Operasional (Level 4 — 6xxx) *'
                      : 'Akun Sumber Dana (Level 4) *'}
                  </label>
                  <SearchableAccountSelect
                    accounts={selectableContra}
                    value={contraCode}
                    onChange={setContraCode}
                    placeholder="Cari akun COA Level 4..."
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Keterangan *
                  </label>
                  <input
                    type="text"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      modalType === 'CashOut'
                        ? 'Misal: Bayar Sewa Gudang Desember / Gaji Admin'
                        : 'Misal: Setoran Modal Awal / Pendapatan Lain'
                    }
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nominal (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="3500000"
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>

                {errorMsg && (
                  <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                    {errorMsg}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setModalType(null)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Simpan &amp; Posting Jurnal
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
