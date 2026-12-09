'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  TrendingUp,
  Ship,
  Plus,
  Trash2,
  Container,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import {
  addManifestCost,
  deleteManifestCost,
  ManifestHppRow,
  updateManifestContainerInfo,
} from '@/app/actions/pro-manifest-hpp';
import { ManifestCostCategory } from '@/types/database';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatDateIndo, formatRupiah } from '@/lib/utils';

const COST_CATEGORIES: ManifestCostCategory[] = [
  'Freight Kapal',
  'Uang Jalan',
  'BBM & Tol',
  'TKBM / Stuffing',
  'Vendor 3PL',
  'Handling',
  'Lainnya',
];

/* Komponen UI Proyeksi HPP & Live Margin Manifest (/pro/manifest-hpp). Memanggil Server Actions: addManifestCost, deleteManifestCost, dan updateManifestContainerInfo dari @/app/actions/pro-manifest-hpp. */
export function ManifestHppClient({ rows }: { rows: ManifestHppRow[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expandedId, setExpandedId] = useState<string | null>(
    rows[0]?.manifest.id || null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteCostId, setDeleteCostId] = useState<string | null>(null);

  // Add cost form
  const [costCategory, setCostCategory] =
    useState<ManifestCostCategory>('Freight Kapal');
  const [vendorName, setVendorName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');

  // Container / armada info edit
  const [editingContainerId, setEditingContainerId] = useState<string | null>(null);
  const [manifestType, setManifestType] = useState('Container');
  const [containerNumber, setContainerNumber] = useState('');
  const [sealNumber, setSealNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [plateNumber, setPlateNumber] = useState('');

  const sumRevenue = rows.reduce((s, r) => s + r.totalRevenue, 0);
  const sumHpp = rows.reduce((s, r) => s + r.totalHpp, 0);
  const sumGrossProfit = sumRevenue - sumHpp;
  const avgMargin =
    sumRevenue > 0 ? Math.round((sumGrossProfit / sumRevenue) * 1000) / 10 : 0;

  /* Memanggil Server Action addManifestCost (POST -> tabel manifest_costs status 'Draft') untuk mengajukan biaya HPP DM ke Finance. */
  const handleAddCost = (e: React.FormEvent, manifestId: string) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await addManifestCost({
        manifest_id: manifestId,
        cost_category: costCategory,
        vendor_name: vendorName,
        description,
        amount: Number(amount || 0),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menambah biaya HPP.');
        return;
      }
      setVendorName('');
      setDescription('');
      setAmount('');
      router.refresh();
    });
  };

  const handleDeleteCost = (costId: string) => {
    setDeleteCostId(costId);
  };

  /* Memanggil Server Action deleteManifestCost (DELETE -> manifest_costs) untuk menghapus item HPP berstatus Draft setelah konfirmasi modal. */
  const executeDeleteCost = () => {
    if (!deleteCostId) return;
    const id = deleteCostId;
    startTransition(async () => {
      const res = await deleteManifestCost(id);
      setDeleteCostId(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menghapus biaya.');
        return;
      }
      router.refresh();
    });
  };

  const openContainerEdit = (row: ManifestHppRow) => {
    setEditingContainerId(row.manifest.id);
    setManifestType(row.manifest.manifest_type || 'Container');
    setContainerNumber(row.manifest.container_number || '');
    setSealNumber(row.manifest.seal_number || '');
    setDriverName(row.manifest.driver_name || '');
    setPlateNumber(row.manifest.plate_number || '');
  };

  /* Memanggil Server Action updateManifestContainerInfo (PATCH -> manifest_shipments) untuk menyimpan moda, kontainer, segel, sopir & nopol. */
  const handleSaveContainer = (manifestId: string) => {
    startTransition(async () => {
      const res = await updateManifestContainerInfo({
        manifest_id: manifestId,
        manifest_type: manifestType,
        container_number: containerNumber,
        seal_number: sealNumber,
        driver_name: driverName,
        plate_number: plateNumber,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan info kontainer.');
        return;
      }
      setEditingContainerId(null);
      router.refresh();
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Proyeksi HPP &amp; Live Margin per Manifest (DM)
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              PRO 2
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Bandingkan langsung Omset seluruh STT di dalam Manifest melawan rincian Biaya HPP (Kapal, Kontainer, Uang Jalan, TKBM, Vendor) untuk melihat Laba Kotor tiap keberangkatan.
          </p>
        </div>
        <Link
          href="/pro/finance/hpp"
          className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>Buka Approval Finance</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Total Omset Manifest
          </div>
          <div className="text-base font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(sumRevenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Total Biaya Langsung (HPP)
          </div>
          <div className="text-base font-extrabold font-mono text-rose-700 mt-1">
            {formatRupiah(sumHpp)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Estimasi Laba Kotor
          </div>
          <div
            className={`text-base font-extrabold font-mono mt-1 ${
              sumGrossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatRupiah(sumGrossProfit)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            Rata-rata Gross Margin
          </div>
          <div className="text-base font-extrabold font-mono text-slate-900 mt-1">
            {avgMargin}%
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Manifest List */}
      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-400">
            Belum ada data Manifest (DM). Buat Manifest terlebih dahulu di menu Daftar Muat.
          </div>
        ) : (
          rows.map((row) => {
            const isOpen = expandedId === row.manifest.id;
            return (
              <div
                key={row.manifest.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden"
              >
                <div
                  onClick={() =>
                    setExpandedId(isOpen ? null : row.manifest.id)
                  }
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center flex-shrink-0">
                      <Ship className="w-4 h-4 text-slate-700" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-gray-900">
                          {row.manifest.manifest_number}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {row.manifest.manifest_type || 'Container'}
                        </span>
                        {row.manifest.container_number && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                            Cont: {row.manifest.container_number}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Tujuan: <strong>{row.manifest.destination_city}</strong> •{' '}
                        {row.manifest.vessel_name || row.manifest.vendor_name} •{' '}
                        {formatDateIndo(row.manifest.departure_date)} •{' '}
                        {row.shipmentsCount} STT
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <div className="text-[10px] text-slate-400">Omset STT</div>
                      <div className="font-mono text-xs font-bold text-gray-900">
                        {formatRupiah(row.totalRevenue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Total HPP</div>
                      <div className="font-mono text-xs font-bold text-rose-700">
                        {formatRupiah(row.totalHpp)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Laba Kotor</div>
                      <div
                        className={`font-mono text-xs font-extrabold ${
                          row.grossProfit >= 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {formatRupiah(row.grossProfit)} ({row.marginPercent}%)
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200 p-4 bg-slate-50/50 space-y-4">
                    {/* Container & Moda Info */}
                    <div className="bg-white border border-slate-200 rounded-md p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <Container className="w-3.5 h-3.5 text-indigo-600" />
                          Detail Moda, Kontainer &amp; Armada
                        </span>
                        {editingContainerId !== row.manifest.id && (
                          <button
                            type="button"
                            onClick={() => openContainerEdit(row)}
                            className="text-[11px] font-bold text-indigo-600 hover:underline"
                          >
                            Edit Detail
                          </button>
                        )}
                      </div>

                      {editingContainerId === row.manifest.id ? (
                        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                          <div>
                            <label className="block text-[10px] text-slate-500">Moda</label>
                            <select
                              value={manifestType}
                              onChange={(e) => setManifestType(e.target.value)}
                              className="w-full h-8 px-2 text-xs border border-slate-300 rounded"
                            >
                              <option value="Container">Container</option>
                              <option value="Trucking">Trucking</option>
                              <option value="Vendor">Vendor 3PL</option>
                              <option value="Kota">Dalam Kota</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500">No. Kontainer</label>
                            <input
                              type="text"
                              value={containerNumber}
                              onChange={(e) => setContainerNumber(e.target.value)}
                              placeholder="MRTU1234567"
                              className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500">No. Segel</label>
                            <input
                              type="text"
                              value={sealNumber}
                              onChange={(e) => setSealNumber(e.target.value)}
                              placeholder="SL-9901"
                              className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500">Sopir</label>
                            <input
                              type="text"
                              value={driverName}
                              onChange={(e) => setDriverName(e.target.value)}
                              className="w-full h-8 px-2 text-xs border border-slate-300 rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500">Nopol Truk</label>
                            <input
                              type="text"
                              value={plateNumber}
                              onChange={(e) => setPlateNumber(e.target.value)}
                              placeholder="L 9123 UX"
                              className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded"
                            />
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveContainer(row.manifest.id)}
                              disabled={isPending}
                              className="h-8 px-3 rounded bg-slate-900 text-white text-xs font-bold"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingContainerId(null)}
                              className="h-8 px-2 rounded bg-slate-100 text-slate-600 text-xs"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-slate-700">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Moda</span>
                            <span className="font-semibold">{row.manifest.manifest_type || 'Container'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">No. Kontainer</span>
                            <span className="font-mono">{row.manifest.container_number || '-'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">No. Segel</span>
                            <span className="font-mono">{row.manifest.seal_number || '-'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Sopir</span>
                            <span>{row.manifest.driver_name || '-'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 block">Nopol</span>
                            <span className="font-mono">{row.manifest.plate_number || '-'}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Add Cost Form */}
                    <form
                      onSubmit={(e) => handleAddCost(e, row.manifest.id)}
                      className="bg-white border border-slate-200 rounded-md p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                    >
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Kategori HPP
                        </label>
                        <select
                          value={costCategory}
                          onChange={(e) =>
                            setCostCategory(e.target.value as ManifestCostCategory)
                          }
                          className="w-full h-8 px-2 text-xs border border-slate-300 rounded"
                        >
                          {COST_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Vendor / Penerima
                        </label>
                        <input
                          type="text"
                          value={vendorName}
                          onChange={(e) => setVendorName(e.target.value)}
                          placeholder="Meratus / Sopir"
                          className="w-full h-8 px-2 text-xs border border-slate-300 rounded"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Keterangan Biaya *
                        </label>
                        <input
                          type="text"
                          required
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Misal: Freight 20ft SBY-Ambon / Uang Jalan"
                          className="w-full h-8 px-2 text-xs border border-slate-300 rounded"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Nominal (Rp) *
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          placeholder="2500000"
                          className="w-full h-8 px-2 text-xs font-mono border border-slate-300 rounded"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="submit"
                          disabled={isPending}
                          className="w-full h-8 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          {isPending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          Tambah HPP
                        </button>
                      </div>
                    </form>

                    {/* Cost Items Table */}
                    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                      <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-700">
                          Rincian Pengajuan Biaya HPP ({row.costs.length} item)
                        </span>
                        <Link
                          href="/pro/finance/hpp"
                          className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Proses Approval &amp; Pembayaran di Finance</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                      <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-3 py-1.5 text-left font-bold">Kategori</th>
                            <th className="px-3 py-1.5 text-left font-bold">Vendor</th>
                            <th className="px-3 py-1.5 text-left font-bold">Keterangan</th>
                            <th className="px-3 py-1.5 text-right font-bold">Nominal HPP</th>
                            <th className="px-3 py-1.5 text-center font-bold">Status Finance</th>
                            <th className="px-3 py-1.5 text-right font-bold">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {row.costs.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="px-3 py-4 text-center text-slate-400"
                              >
                                Belum ada rincian biaya HPP. Tambahkan komponen biaya kapal, uang jalan, atau TKBM di atas.
                              </td>
                            </tr>
                          ) : (
                            row.costs.map((c) => (
                              <tr key={c.id}>
                                <td className="px-3 py-1.5 font-semibold text-gray-900">
                                  {c.cost_category}
                                </td>
                                <td className="px-3 py-1.5 text-slate-600">
                                  {c.vendor_name || '-'}
                                </td>
                                <td className="px-3 py-1.5 text-slate-700">
                                  {c.description}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono font-bold text-gray-900">
                                  {formatRupiah(c.amount)}
                                </td>
                                <td className="px-3 py-1.5 text-center">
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
                                <td className="px-3 py-1.5 text-right">
                                  {c.approval_status === 'Draft' && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCost(c.id)}
                                      disabled={isPending}
                                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                                      title="Hapus"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteCostId)}
        title="Hapus Item Biaya HPP Manifest?"
        description="Komponen biaya HPP berstatus Draft ini akan dihapus dari proyeksi Manifest."
        confirmLabel="Ya, Hapus Biaya"
        variant="danger"
        loading={isPending}
        onConfirm={executeDeleteCost}
        onCancel={() => setDeleteCostId(null)}
      />
    </div>
  );
}
