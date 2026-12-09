'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileSpreadsheet,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  Download,
  Printer,
} from 'lucide-react';
import {
  createMemorialJournal,
  LedgerPageBundle,
  syncExistingTransactionsToLedger,
} from '@/app/actions/pro-accounting';
import { SearchableAccountSelect } from '@/components/pro/SearchableAccountSelect';
import { TablePagination } from '@/components/ui/TablePagination';
import { formatDateIndo, formatRupiah } from '@/lib/utils';

type TabKey = 'ledger' | 'journal' | 'memorial';

/* Komponen UI Buku Besar (GL), Jurnal Umum & Jurnal Memorial (/pro/accounting/ledger). Memanggil Server Actions: syncExistingTransactionsToLedger dan createMemorialJournal dari @/app/actions/pro-accounting. */
export function LedgerClient({
  bundle,
  initialTab,
}: {
  bundle: LedgerPageBundle;
  initialTab: TabKey;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync tab when navigated via sidebar links (?tab=journal vs ?tab=ledger)
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Date, Description Filters & Pagination
  const [dateFrom, setDateFrom] = useState(bundle.filters.dateFrom || '');
  const [dateTo, setDateTo] = useState(bundle.filters.dateTo || '');
  const [descSearch, setDescSearch] = useState(bundle.filters.search || '');
  const [journalDateFrom, setJournalDateFrom] = useState('');
  const [journalDateTo, setJournalDateTo] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState(25);
  const [journalPage, setJournalPage] = useState(1);
  const [journalPageSize, setJournalPageSize] = useState(25);

  /* Mengekspor seluruh baris mutasi Buku Besar akun terpilih menjadi file CSV kompatibel Excel (UTF-8 BOM). */
  const handleExportLedgerCsv = () => {
    const acc = bundle.selectedAccount;
    if (!acc) return;
    const headers = [
      'No Jurnal',
      'Tanggal',
      'Sumber',
      'Deskripsi',
      'Akun Lawan',
      'Saldo Awal',
      'Debit',
      'Kredit',
      'Saldo Akhir',
    ];
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = bundle.ledgerMovements.map((m) =>
      [
        m.entryNumber,
        m.entryDate,
        m.sourceType,
        m.description,
        m.contraAccounts,
        m.beginningBalance,
        m.debit,
        m.credit,
        m.runningBalance,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Buku_Besar_${acc.code}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Memorial Journal Form
  const [memDate, setMemDate] = useState(new Date().toISOString().slice(0, 10));
  const [memDesc, setMemDesc] = useState('');
  const [memLines, setMemLines] = useState<
    Array<{ account_code: string; debit: string; credit: string }>
  >([
    {
      account_code: bundle.postableAccounts[0]?.code || '1101',
      debit: '',
      credit: '',
    },
    {
      account_code: bundle.postableAccounts[1]?.code || '3101',
      debit: '',
      credit: '',
    },
  ]);

  const totalMemDebit = memLines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const totalMemCredit = memLines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const memBalanced =
    totalMemDebit > 0 && Math.abs(totalMemDebit - totalMemCredit) < 0.01;

  const filteredJournals = useMemo(() => {
    let list =
      sourceFilter === 'ALL'
        ? bundle.journals
        : bundle.journals.filter((j) => j.source_type === sourceFilter);
    if (journalDateFrom) {
      list = list.filter((j) => j.entry_date >= journalDateFrom);
    }
    if (journalDateTo) {
      list = list.filter((j) => j.entry_date <= journalDateTo);
    }
    if (descSearch.trim()) {
      const q = descSearch.trim().toLowerCase();
      list = list.filter(
        (j) =>
          j.description.toLowerCase().includes(q) ||
          j.entry_number.toLowerCase().includes(q) ||
          (j.lines || []).some(
            (l) =>
              l.account_code.toLowerCase().includes(q) ||
              l.account_name.toLowerCase().includes(q)
          )
      );
    }
    return list;
  }, [bundle.journals, sourceFilter, descSearch, journalDateFrom, journalDateTo]);

  const journalTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const j of filteredJournals) {
      for (const l of j.lines || []) {
        debit += Number(l.debit || 0);
        credit += Number(l.credit || 0);
      }
    }
    return { debit, credit };
  }, [filteredJournals]);

  const paginatedLedgerMovements = useMemo(() => {
    const start = (ledgerPage - 1) * ledgerPageSize;
    return bundle.ledgerMovements.slice(start, start + ledgerPageSize);
  }, [bundle.ledgerMovements, ledgerPage, ledgerPageSize]);

  const paginatedJournals = useMemo(() => {
    const start = (journalPage - 1) * journalPageSize;
    return filteredJournals.slice(start, start + journalPageSize);
  }, [filteredJournals, journalPage, journalPageSize]);

  const navigateLedger = (next: {
    account?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    params.set('tab', 'ledger');
    const acc = next.account ?? bundle.selectedAccount?.code ?? '';
    const df = next.dateFrom ?? dateFrom;
    const dt = next.dateTo ?? dateTo;
    const sr = next.search ?? descSearch;
    if (acc) params.set('account', acc);
    if (df) params.set('dateFrom', df);
    if (dt) params.set('dateTo', dt);
    if (sr) params.set('search', sr);
    router.push(`/pro/accounting/ledger?${params.toString()}`);
  };

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    navigateLedger({});
  };

  const handleResetFilter = () => {
    setDateFrom('');
    setDateTo('');
    setDescSearch('');
    navigateLedger({ dateFrom: '', dateTo: '', search: '' });
  };

  /* Memanggil Server Action syncExistingTransactionsToLedger (POST idempoten) untuk menarik STT & Pelunasan Invoice lama ke GL. */
  const handleSync = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    startTransition(async () => {
      const res = await syncExistingTransactionsToLedger();
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyinkronkan jurnal.');
        return;
      }
      setStatusMsg(
        res.createdCount > 0
          ? `Berhasil menyinkronkan ${res.createdCount} transaksi ke Jurnal & Buku Besar.`
          : 'Semua transaksi sudah tersinkronisasi.'
      );
      router.refresh();
    });
  };

  /* Memanggil Server Action createMemorialJournal (POST -> journal_entries & journal_lines) dengan validasi wajib seimbang Debit == Kredit. */
  const handleSubmitMemorial = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    startTransition(async () => {
      const res = await createMemorialJournal({
        entry_date: memDate,
        description: memDesc,
        lines: memLines.map((l) => ({
          account_code: l.account_code,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        })),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan jurnal memorial.');
        return;
      }
      setMemDesc('');
      setMemLines([
        {
          account_code: bundle.postableAccounts[0]?.code || '1101',
          debit: '',
          credit: '',
        },
        {
          account_code: bundle.postableAccounts[1]?.code || '3101',
          debit: '',
          credit: '',
        },
      ]);
      setStatusMsg('Jurnal Memorial berhasil diposting ke Buku Besar.');
      setActiveTab('journal');
      router.refresh();
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Buku Besar (General Ledger) &amp; Jurnal Umum
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              AKUNTANSI PRO
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Cari akun COA secara instan, filter rentang tanggal, audit Saldo Awal → Debit/Kredit → Saldo Akhir, serta input Jurnal Memorial.
          </p>
        </div>

        {bundle.canManageFinance && (
          <button
            type="button"
            onClick={handleSync}
            disabled={isPending}
            className="h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 self-start"
          >
            {isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Sinkronkan Jurnal Data Lama
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`px-3 h-8 rounded-md text-xs font-bold ${
            activeTab === 'ledger'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Buku Besar (Per Akun)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('journal')}
          className={`px-3 h-8 rounded-md text-xs font-bold ${
            activeTab === 'journal'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Jurnal Umum ({bundle.journals.length})
        </button>
        {bundle.canManageFinance && (
          <button
            type="button"
            onClick={() => setActiveTab('memorial')}
            className={`px-3 h-8 rounded-md text-xs font-bold ${
              activeTab === 'memorial'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            + Input Jurnal Memorial
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {statusMsg}
        </div>
      )}

      {/* TAB 1: BUKU BESAR PER AKUN */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          {/* Searchable Filter Bar */}
          <form
            onSubmit={handleApplyFilter}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* Searchable Combobox Akun COA */}
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Pilih / Cari Akun COA (Level 4)
                </label>
                <SearchableAccountSelect
                  accounts={bundle.postableAccounts}
                  value={bundle.selectedAccount?.code || ''}
                  onChange={(code) => navigateLedger({ account: code })}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="md:col-span-3 flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={descSearch}
                    onChange={(e) => setDescSearch(e.target.value)}
                    placeholder="Cari STT / Deskripsi..."
                    className="w-full h-9 pl-8 pr-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex-shrink-0"
                >
                  Filter
                </button>
                {(dateFrom || dateTo || descSearch) && (
                  <button
                    type="button"
                    onClick={handleResetFilter}
                    title="Reset Filter"
                    className="h-9 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
              <div className="bg-slate-50 rounded-md px-3 py-2">
                <div className="text-[10px] text-slate-500 font-semibold">
                  Saldo Awal Periode
                </div>
                <div className="font-mono text-xs font-bold text-slate-800 mt-0.5">
                  {formatRupiah(bundle.openingBalance)}
                </div>
              </div>
              <div className="bg-slate-50 rounded-md px-3 py-2">
                <div className="text-[10px] text-slate-500 font-semibold">
                  Total Debit
                </div>
                <div className="font-mono text-xs font-bold text-gray-900 mt-0.5">
                  {formatRupiah(bundle.ledgerSummary.totalDebit)}
                </div>
              </div>
              <div className="bg-slate-50 rounded-md px-3 py-2">
                <div className="text-[10px] text-slate-500 font-semibold">
                  Total Kredit
                </div>
                <div className="font-mono text-xs font-bold text-gray-900 mt-0.5">
                  {formatRupiah(bundle.ledgerSummary.totalCredit)}
                </div>
              </div>
              <div className="bg-indigo-50 border border-indigo-200 rounded-md px-3 py-2">
                <div className="text-[10px] text-indigo-700 font-bold">
                  Saldo Akhir (End Balance)
                </div>
                <div className="font-mono text-xs font-extrabold text-indigo-900 mt-0.5">
                  {formatRupiah(bundle.ledgerSummary.closingBalance)}
                </div>
              </div>
            </div>
          </form>

          {/* MDU-Style General Ledger Audit Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900 text-white text-xs font-bold flex flex-wrap items-center justify-between gap-2">
              <span>
                [{bundle.selectedAccount?.code}] {bundle.selectedAccount?.name}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[11px] text-amber-300">
                  Saldo Normal: {bundle.selectedAccount?.normal_balance} • Balance:{' '}
                  {formatRupiah(bundle.ledgerSummary.closingBalance)}
                </span>
                <button
                  type="button"
                  onClick={handleExportLedgerCsv}
                  className="no-print h-7 px-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-white inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print h-7 px-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-white inline-flex items-center gap-1"
                >
                  <Printer className="w-3 h-3" />
                  Cetak
                </button>
              </div>
            </div>
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2 text-left font-bold">No. Jurnal</th>
                    <th className="px-3 py-2 text-left font-bold">Tanggal</th>
                    <th className="px-3 py-2 text-left font-bold">Deskripsi Transaksi</th>
                    <th className="px-3 py-2 text-center font-bold">Akun Lawan</th>
                    <th className="px-3 py-2 text-right font-bold">Saldo Awal</th>
                    <th className="px-3 py-2 text-right font-bold">Debit</th>
                    <th className="px-3 py-2 text-right font-bold">Kredit</th>
                    <th className="px-3 py-2 text-right font-bold">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dateFrom && ledgerPage === 1 && (
                    <tr className="bg-amber-50/60 font-semibold">
                      <td className="px-3 py-2 font-mono text-slate-500">—</td>
                      <td className="px-3 py-2 text-slate-600">
                        &lt; {formatDateIndo(dateFrom)}
                      </td>
                      <td className="px-3 py-2 text-amber-900">
                        Saldo Awal Periode (Carry Forward)
                      </td>
                      <td className="px-3 py-2 text-center text-slate-400">—</td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        —
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-400">
                        -
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-400">
                        -
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-amber-900">
                        {formatRupiah(bundle.openingBalance)}
                      </td>
                    </tr>
                  )}

                  {paginatedLedgerMovements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-8 text-center text-slate-400"
                      >
                        Belum ada mutasi pada akun &amp; periode ini. Klik &quot;Sinkronkan Jurnal Data Lama&quot; di kanan atas untuk menarik transaksi STT &amp; Invoice.
                      </td>
                    </tr>
                  ) : (
                    paginatedLedgerMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-gray-900 whitespace-nowrap">
                          {m.entryNumber}
                          <span className="block text-[9px] font-sans font-semibold text-slate-500">
                            {m.sourceType}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-600">
                          {formatDateIndo(m.entryDate)}
                        </td>
                        <td className="px-3 py-2 text-slate-700 max-w-sm">
                          {m.description}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-[11px] text-slate-600">
                          {m.contraAccounts}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-slate-500 whitespace-nowrap">
                          {formatRupiah(m.beginningBalance)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-gray-900 whitespace-nowrap">
                          {m.debit > 0 ? formatRupiah(m.debit) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-gray-900 whitespace-nowrap">
                          {m.credit > 0 ? formatRupiah(m.credit) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {formatRupiah(m.runningBalance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={ledgerPage}
              pageSize={ledgerPageSize}
              totalItems={bundle.ledgerMovements.length}
              onPageChange={setLedgerPage}
              onPageSizeChange={setLedgerPageSize}
            />
          </div>
        </div>
      )}

      {/* TAB 2: JURNAL UMUM */}
      {activeTab === 'journal' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-gray-900">
              Jurnal Umum Kronologis ({filteredJournals.length} entri)
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="date"
                value={journalDateFrom}
                onChange={(e) => {
                  setJournalDateFrom(e.target.value);
                  setJournalPage(1);
                }}
                title="Dari Tanggal"
                className="h-8 px-2 text-xs border border-slate-300 rounded-md"
              />
              <span className="text-xs text-slate-400">s/d</span>
              <input
                type="date"
                value={journalDateTo}
                onChange={(e) => {
                  setJournalDateTo(e.target.value);
                  setJournalPage(1);
                }}
                title="Sampai Tanggal"
                className="h-8 px-2 text-xs border border-slate-300 rounded-md"
              />
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={descSearch}
                  onChange={(e) => {
                    setDescSearch(e.target.value);
                    setJournalPage(1);
                  }}
                  placeholder="Cari no jurnal / akun / STT..."
                  className="h-8 pl-8 pr-2 text-xs border border-slate-300 rounded-md w-44"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setJournalPage(1);
                }}
                className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="ALL">Semua Sumber</option>
                <option value="STT">STT</option>
                <option value="Payment">Payment Invoice</option>
                <option value="HPP">Approval HPP</option>
                <option value="HPP_Payment">Bayar HPP</option>
                <option value="CashIn">Kas Masuk</option>
                <option value="CashOut">Kas Keluar</option>
                <option value="Tax">Bukti Potong PPh</option>
                <option value="Memorial">Jurnal Memorial</option>
              </select>
            </div>
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 text-left font-bold">Tanggal / No. Jurnal</th>
                  <th className="px-3 py-2 text-left font-bold">Sumber &amp; Keterangan</th>
                  <th className="px-3 py-2 text-left font-bold">Akun COA</th>
                  <th className="px-3 py-2 text-right font-bold">Debit</th>
                  <th className="px-3 py-2 text-right font-bold">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedJournals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Belum ada entri jurnal.
                    </td>
                  </tr>
                ) : (
                  paginatedJournals.flatMap((j) =>
                    (j.lines || []).map((line, idx) => (
                      <tr
                        key={line.id}
                        className={idx === 0 ? 'bg-white' : 'bg-slate-50/40'}
                      >
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {idx === 0 && (
                            <>
                              <div className="font-mono font-bold text-gray-900">
                                {j.entry_number}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {formatDateIndo(j.entry_date)}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          {idx === 0 && (
                            <>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold mr-1.5">
                                {j.source_type}
                              </span>
                              <span className="text-slate-700">{j.description}</span>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="font-mono text-[10px] text-slate-500 mr-1">
                            {line.account_code}
                          </span>
                          <span
                            className={
                              line.credit > 0
                                ? 'pl-3 text-slate-700'
                                : 'font-semibold text-gray-900'
                            }
                          >
                            {line.account_name}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono text-gray-900">
                          {line.debit > 0 ? formatRupiah(line.debit) : '-'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono text-gray-900">
                          {line.credit > 0 ? formatRupiah(line.credit) : '-'}
                        </td>
                      </tr>
                    ))
                  )
                )}
              </tbody>
              {filteredJournals.length > 0 && (
                <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-gray-900">
                  <tr>
                    <td colSpan={3} className="px-3 py-2 text-right uppercase text-[11px]">
                      Total Jurnal Umum ({filteredJournals.length} entri)
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatRupiah(journalTotals.debit)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatRupiah(journalTotals.credit)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <TablePagination
            page={journalPage}
            pageSize={journalPageSize}
            totalItems={filteredJournals.length}
            onPageChange={setJournalPage}
            onPageSizeChange={setJournalPageSize}
          />
        </div>
      )}

      {/* TAB 3: INPUT JURNAL MEMORIAL */}
      {activeTab === 'memorial' && bundle.canManageFinance && (
        <form
          onSubmit={handleSubmitMemorial}
          className="bg-white border border-slate-200 rounded-lg p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tanggal Jurnal
              </label>
              <input
                type="date"
                value={memDate}
                onChange={(e) => setMemDate(e.target.value)}
                className="w-full h-8 px-2 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Keterangan Jurnal Memorial *
              </label>
              <input
                type="text"
                required
                value={memDesc}
                onChange={(e) => setMemDesc(e.target.value)}
                placeholder="Misal: Setoran Modal Awal / Penyesuaian Kas"
                className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="space-y-2">
            {memLines.map((line, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <SearchableAccountSelect
                    accounts={bundle.postableAccounts.filter((a) => a.is_active)}
                    value={line.account_code}
                    onChange={(code) => {
                      const next = [...memLines];
                      next[i].account_code = code;
                      setMemLines(next);
                    }}
                    compact
                  />
                </div>
                <div className="col-span-2">
                  <input
                    type="number"
                    min={0}
                    placeholder="Debit"
                    value={line.debit}
                    onChange={(e) => {
                      const next = [...memLines];
                      next[i].debit = e.target.value;
                      if (e.target.value) next[i].credit = '';
                      setMemLines(next);
                    }}
                    className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min={0}
                    placeholder="Kredit"
                    value={line.credit}
                    onChange={(e) => {
                      const next = [...memLines];
                      next[i].credit = e.target.value;
                      if (e.target.value) next[i].debit = '';
                      setMemLines(next);
                    }}
                    className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div className="col-span-1 text-right">
                  {memLines.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setMemLines(memLines.filter((_, idx) => idx !== i))
                      }
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setMemLines([
                  ...memLines,
                  {
                    account_code: bundle.postableAccounts[0]?.code || '1101',
                    debit: '',
                    credit: '',
                  },
                ])
              }
              className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Baris Akun
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 text-xs">
            <div className="flex items-center gap-3 font-mono">
              <span>
                Debit: <strong>{formatRupiah(totalMemDebit)}</strong>
              </span>
              <span>
                Kredit: <strong>{formatRupiah(totalMemCredit)}</strong>
              </span>
              {memBalanced ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> BALANCE
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" /> Selisih:{' '}
                  {formatRupiah(Math.abs(totalMemDebit - totalMemCredit))}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={isPending || !memBalanced}
              className="h-8 px-4 rounded-md bg-slate-900 disabled:bg-slate-300 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Posting Jurnal Memorial
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
