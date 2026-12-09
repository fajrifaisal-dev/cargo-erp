'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  CheckSquare,
  CheckCircle2,
  Banknote,
  FileSpreadsheet,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import {
  approveManifestCost,
  createTaxWithholding,
  payManifestCost,
} from '@/app/actions/pro-finance';
import {
  ChartOfAccount,
  Invoice,
  ManifestCost,
  TaxWithholding,
} from '@/types/database';
import { SearchableAccountSelect } from '@/components/pro/SearchableAccountSelect';
import { TablePagination } from '@/components/ui/TablePagination';
import { formatDateIndo, formatRupiah } from '@/lib/utils';

interface HppTaxClientProps {
  costs: ManifestCost[];
  taxWithholdings: TaxWithholding[];
  unpaidInvoices: Invoice[];
  cashAccounts: ChartOfAccount[];
  canManageFinance: boolean;
}

/* Komponen UI Approval HPP & Bukti Potong PPh (/pro/finance/hpp). Memanggil Server Actions: approveManifestCost, payManifestCost, dan createTaxWithholding dari @/app/actions/pro-finance. */
export function HppTaxClient({
  costs,
  taxWithholdings,
  unpaidInvoices,
  cashAccounts,
  canManageFinance,
}: HppTaxClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'hpp' | 'tax'>('hpp');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [hppPage, setHppPage] = useState(1);
  const [hppPageSize, setHppPageSize] = useState(25);
  const [taxPage, setTaxPage] = useState(1);
  const [taxPageSize, setTaxPageSize] = useState(25);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Pay HPP Modal
  const [payTarget, setPayTarget] = useState<ManifestCost | null>(null);
  const [payCashCode, setPayCashCode] = useState(
    cashAccounts.find((c) => c.code === '1102')?.code ||
      cashAccounts[0]?.code ||
      '1102'
  );

  // Tax Modal
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState(unpaidInvoices[0]?.id || '');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [taxDate, setTaxDate] = useState(new Date().toISOString().slice(0, 10));
  const [taxType, setTaxType] = useState('PPh 23');
  const [taxRate, setTaxRate] = useState('2');
  const [notes, setNotes] = useState('');

  const selectedInvoice = useMemo(
    () => unpaidInvoices.find((i) => i.id === invoiceId) || null,
    [unpaidInvoices, invoiceId]
  );

  const previewTaxAmount = useMemo(() => {
    if (!selectedInvoice) return 0;
    return Math.round(
      (Number(selectedInvoice.total_amount || 0) * Number(taxRate || 0)) / 100
    );
  }, [selectedInvoice, taxRate]);

  const previewRemainingAfterTax = useMemo(() => {
    if (!selectedInvoice) return 0;
    const currentRem = Math.max(
      0,
      Number(selectedInvoice.total_amount || 0) -
        Number(selectedInvoice.paid_amount || 0)
    );
    return currentRem - previewTaxAmount;
  }, [selectedInvoice, previewTaxAmount]);

  const draftTotal = costs
    .filter((c) => c.approval_status === 'Draft')
    .reduce((s, c) => s + Number(c.amount || 0), 0);
  const approvedTotal = costs
    .filter((c) => c.approval_status === 'Approved')
    .reduce((s, c) => s + Number(c.amount || 0), 0);
  const paidTotal = costs
    .filter((c) => c.approval_status === 'Paid')
    .reduce((s, c) => s + Number(c.amount || 0), 0);

  const filteredCosts = useMemo(
    () =>
      statusFilter === 'ALL'
        ? costs
        : costs.filter((c) => c.approval_status === statusFilter),
    [costs, statusFilter]
  );

  const paginatedCosts = useMemo(() => {
    const start = (hppPage - 1) * hppPageSize;
    return filteredCosts.slice(start, start + hppPageSize);
  }, [filteredCosts, hppPage, hppPageSize]);

  const paginatedTaxes = useMemo(() => {
    const start = (taxPage - 1) * taxPageSize;
    return taxWithholdings.slice(start, start + taxPageSize);
  }, [taxWithholdings, taxPage, taxPageSize]);

  /* Memanggil Server Action approveManifestCost (PATCH -> manifest_costs + auto-jurnal D: Biaya HPP / K: Hutang HPP). */
  const handleApprove = (id: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await approveManifestCost(id);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal approve HPP.');
        return;
      }
      setSuccessMsg(
        'HPP berhasil di-approve & otomatis dijurnal sesuai Mapping Akun (D: Biaya HPP / K: Hutang HPP).'
      );
      router.refresh();
    });
  };

  /* Memanggil Server Action payManifestCost (PATCH -> manifest_costs Paid + auto-jurnal D: Hutang HPP / K: Kas/Bank pilihan). */
  const executePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await payManifestCost(payTarget.id, payCashCode);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mencatat pembayaran HPP.');
        return;
      }
      setPayTarget(null);
      setSuccessMsg(
        `Pembayaran HPP tercatat lunas via [${payCashCode}] & otomatis dijurnal (D: Hutang HPP / K: Kas/Bank).`
      );
      router.refresh();
    });
  };

  const handleTaxTypeChange = (nextType: string) => {
    setTaxType(nextType);
    if (nextType === 'PPh 23') setTaxRate('2');
    else if (nextType === 'PPh 15') setTaxRate('1.2');
  };

  /* Memanggil Server Action createTaxWithholding (POST -> tax_withholdings, kurangi piutang invoice + auto-jurnal D: Uang Muka PPh / K: Piutang). */
  const handleCreateTax = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await createTaxWithholding({
        invoice_id: invoiceId,
        certificate_number: certificateNumber,
        tax_date: taxDate,
        tax_type: taxType,
        tax_rate: Number(taxRate || 0),
        notes,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan Bukti Potong PPh.');
        return;
      }
      setTaxModalOpen(false);
      setCertificateNumber('');
      setNotes('');
      setSuccessMsg(
        'Bukti Potong PPh tersimpan, memotong piutang Invoice & otomatis dijurnal (D: Uang Muka PPh / K: Piutang).'
      );
      router.refresh();
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Approval HPP Manifest (AP) &amp; Bukti Potong Pajak (PPh)
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              PRO 4
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola persetujuan &amp; pelunasan HPP vendor/kapal/sopir serta pencatatan Bukti Potong PPh 23/15 pelanggan (otomatis membentuk Jurnal Double-Entry).
          </p>
        </div>

        {canManageFinance && activeTab === 'tax' && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setTaxModalOpen(true);
            }}
            className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 self-start shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Catat Bukti Potong PPh
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('hpp')}
            className={`px-3 h-8 rounded-md text-xs font-bold inline-flex items-center gap-1.5 ${
              activeTab === 'hpp'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            Approval &amp; Bayar HPP ({costs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tax')}
            className={`px-3 h-8 rounded-md text-xs font-bold inline-flex items-center gap-1.5 ${
              activeTab === 'tax'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Bukti Potong PPh ({taxWithholdings.length})
          </button>
        </div>

        {activeTab === 'hpp' && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setHppPage(1);
            }}
            className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Status</option>
            <option value="Draft">Draft (Menunggu Approval)</option>
            <option value="Approved">Approved (Siap Dibayar)</option>
            <option value="Paid">Paid (Lunas)</option>
          </select>
        )}
      </div>

      {!canManageFinance && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          Mode Lihat Saja: Aksi Approval/Pembayaran HPP dan input Bukti Potong PPh khusus Role Finance atau Master Admin.
        </div>
      )}

      {errorMsg && !payTarget && !taxModalOpen && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {/* TAB 1: FULL-WIDTH APPROVAL & BAYAR HPP */}
      {activeTab === 'hpp' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-semibold text-amber-700">
                Menunggu Approval (Draft)
              </div>
              <div className="text-base font-extrabold font-mono text-gray-900 mt-1">
                {formatRupiah(draftTotal)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-semibold text-blue-700">
                Hutang HPP Siap Dibayar (Approved)
              </div>
              <div className="text-base font-extrabold font-mono text-blue-800 mt-1">
                {formatRupiah(approvedTotal)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-semibold text-emerald-700">
                Total HPP Lunas (Paid)
              </div>
              <div className="text-base font-extrabold font-mono text-emerald-700 mt-1">
                {formatRupiah(paidTotal)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-900 text-white sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-bold">Manifest (DM)</th>
                    <th className="px-3 py-2.5 text-left font-bold">Kategori Biaya HPP</th>
                    <th className="px-3 py-2.5 text-left font-bold">Vendor / Keterangan</th>
                    <th className="px-3 py-2.5 text-right font-bold">Nominal</th>
                    <th className="px-3 py-2.5 text-center font-bold">Status</th>
                    <th className="px-3 py-2.5 text-right font-bold">Aksi Finance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCosts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Belum ada pengajuan HPP Manifest. Tambahkan biaya proyeksi di menu HPP &amp; Margin DM.
                      </td>
                    </tr>
                  ) : (
                    paginatedCosts.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-gray-900">
                          {c.manifest?.manifest_number || '-'}
                          <div className="text-[10px] font-sans font-normal text-slate-500">
                            {c.manifest?.destination_city}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-800">
                          {c.cost_category}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          <span className="font-semibold text-gray-900">
                            {c.vendor_name || '-'}
                          </span>{' '}
                          — {c.description}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-gray-900">
                          {formatRupiah(c.amount)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              c.approval_status === 'Paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.approval_status === 'Approved'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {c.approval_status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {canManageFinance && c.approval_status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(c.id)}
                              disabled={isPending}
                              className="h-7 px-2.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                          )}
                          {canManageFinance && c.approval_status === 'Approved' && (
                            <button
                              type="button"
                              onClick={() => {
                                setErrorMsg(null);
                                setPayTarget(c);
                              }}
                              disabled={isPending}
                              className="h-7 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <Banknote className="w-3 h-3" />
                              Bayar Lunas
                            </button>
                          )}
                          {c.approval_status === 'Paid' && (
                            <span className="text-[11px] text-emerald-700 font-semibold">
                              Lunas
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={hppPage}
              pageSize={hppPageSize}
              totalItems={filteredCosts.length}
              onPageChange={setHppPage}
              onPageSizeChange={setHppPageSize}
            />
          </div>
        </div>
      )}

      {/* TAB 2: FULL-WIDTH BUKTI POTONG PPH */}
      {activeTab === 'tax' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-white sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 text-left font-bold">No. Bukti Potong</th>
                  <th className="px-3 py-2.5 text-left font-bold">Invoice / Member</th>
                  <th className="px-3 py-2.5 text-left font-bold">Tanggal</th>
                  <th className="px-3 py-2.5 text-left font-bold">Jenis &amp; Tarif</th>
                  <th className="px-3 py-2.5 text-right font-bold">DPP (Invoice)</th>
                  <th className="px-3 py-2.5 text-right font-bold">Nilai Potong PPh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTaxes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Belum ada pencatatan Bukti Potong PPh. Klik &quot;+ Catat Bukti Potong PPh&quot; di kanan atas.
                    </td>
                  </tr>
                ) : (
                  paginatedTaxes.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold text-gray-900">
                        {t.certificate_number}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-indigo-700">
                          {t.invoice?.invoice_number}
                        </span>
                        <div className="text-[10px] text-slate-500">
                          {t.member?.name}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {formatDateIndo(t.tax_date)}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {t.tax_type} ({t.tax_rate}%)
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {formatRupiah(t.base_amount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                        {formatRupiah(t.withheld_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={taxPage}
            pageSize={taxPageSize}
            totalItems={taxWithholdings.length}
            onPageChange={setTaxPage}
            onPageSizeChange={setTaxPageSize}
          />
        </div>
      )}

      {/* MODAL BAYAR HPP (PILIH AKUN KAS/BANK PEMBAYAR) */}
      {payTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => !isPending && setPayTarget(null)}
          >
            <div
              className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-xs font-extrabold uppercase tracking-wider">
                    Pelunasan HPP Manifest
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  disabled={isPending}
                  className="p-1 rounded text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={executePay} className="p-5 space-y-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-mono font-bold text-gray-900">
                    {payTarget.manifest?.manifest_number} — {payTarget.cost_category}
                  </div>
                  <div className="text-slate-600">{payTarget.description}</div>
                  <div className="font-mono text-sm font-extrabold text-emerald-700 pt-1">
                    Nominal Bayar: {formatRupiah(payTarget.amount)}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Bayar Menggunakan Akun Kas / Bank *
                  </label>
                  <SearchableAccountSelect
                    accounts={cashAccounts}
                    value={payCashCode}
                    onChange={setPayCashCode}
                    placeholder="Pilih Kas Besar / Bank..."
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Pilih Kas Besar (1101) untuk Uang Jalan/TKBM tunai atau Bank (1102+) untuk transfer pelayaran.
                  </p>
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
                    onClick={() => setPayTarget(null)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Konfirmasi Bayar Lunas
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL CATAT BUKTI POTONG PPH */}
      {taxModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => !isPending && setTaxModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                    Catat Bukti Potong PPh Pelanggan
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTaxModalOpen(false)}
                  disabled={isPending}
                  className="p-1 rounded text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleCreateTax} className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Pilih Invoice Belum Lunas *
                  </label>
                  <select
                    required
                    value={invoiceId}
                    onChange={(e) => setInvoiceId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">-- Pilih Invoice --</option>
                    {unpaidInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.member?.name} ({formatRupiah(inv.total_amount)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      No. Bukti Potong *
                    </label>
                    <input
                      type="text"
                      required
                      value={certificateNumber}
                      onChange={(e) => setCertificateNumber(e.target.value)}
                      placeholder="BP-PPH23-001"
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tanggal Bupot
                    </label>
                    <input
                      type="date"
                      value={taxDate}
                      onChange={(e) => setTaxDate(e.target.value)}
                      className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Jenis PPh
                    </label>
                    <select
                      value={taxType}
                      onChange={(e) => handleTaxTypeChange(e.target.value)}
                      className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md"
                    >
                      <option value="PPh 23">PPh 23 (Jasa 2%)</option>
                      <option value="PPh 15">PPh 15 (Pelayaran 1.2%)</option>
                      <option value="PPh Lainnya">PPh Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tarif (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={100}
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                {/* Live Calculation Preview */}
                {selectedInvoice && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-500">DPP (Total Invoice):</span>
                      <span className="font-semibold text-gray-900">
                        {formatRupiah(selectedInvoice.total_amount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-500">
                        Potongan {taxType} ({taxRate || 0}%):
                      </span>
                      <span className="font-bold text-emerald-700">
                        {formatRupiah(previewTaxAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1">
                      <span className="font-sans text-slate-600 font-semibold">
                        Sisa Piutang Setelah PPh:
                      </span>
                      <span
                        className={`font-extrabold ${
                          previewRemainingAfterTax < 0
                            ? 'text-rose-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {formatRupiah(previewRemainingAfterTax)}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Catatan
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Opsional"
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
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
                    onClick={() => setTaxModalOpen(false)}
                    className="h-9 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !invoiceId || previewRemainingAfterTax < 0}
                    className="h-9 px-4 rounded-lg bg-slate-900 disabled:bg-slate-300 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Simpan Bukti Potong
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
