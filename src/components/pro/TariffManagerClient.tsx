'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  Tag,
  Plus,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  Search,
  Loader2,
  Calculator,
  X,
} from 'lucide-react';
import { Member, Tariff } from '@/types/database';
import { IndonesiaCity } from '@/lib/indonesia-regions';
import {
  checkMemberCreditLimit,
  createTariff,
  deleteTariff,
} from '@/app/actions/pro-tariffs';
import { CreditLimitCheck } from '@/lib/pro-finance-calc';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { TablePagination } from '@/components/ui/TablePagination';
import { formatRupiah } from '@/lib/utils';

interface TariffManagerClientProps {
  initialTariffs: Tariff[];
  members: Member[];
  regions: IndonesiaCity[];
}

/* Komponen UI Master Tarif & Limit Piutang (/pro/tariffs). Memanggil Server Actions: createTariff, deleteTariff, dan checkMemberCreditLimit dari @/app/actions/pro-tariffs. */
export function TariffManagerClient({
  initialTariffs,
  members,
  regions,
}: TariffManagerClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Modal toggles
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCreditModal, setShowCreditModal] = useState(false);

  // Add Tariff Form
  const [memberId, setMemberId] = useState('');
  const [originCity, setOriginCity] = useState('Surabaya');
  const [destinationCity, setDestinationCity] = useState('');
  const [serviceType, setServiceType] = useState('Port to Door');
  const [transportVia, setTransportVia] = useState('Laut');
  const [ratePerKg, setRatePerKg] = useState('');
  const [ratePerCbm, setRatePerCbm] = useState('');
  const [minChargeKg, setMinChargeKg] = useState('50');
  const [estimatedDays, setEstimatedDays] = useState('4-6 hari');

  // Credit Limit Simulator
  const [checkMemberId, setCheckMemberId] = useState(members[0]?.id || '');
  const [checkBillAmount, setCheckBillAmount] = useState('5000000');
  const [creditResult, setCreditResult] = useState<CreditLimitCheck | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialTariffs;
    return initialTariffs.filter(
      (t) =>
        t.origin_city.toLowerCase().includes(q) ||
        t.destination_city.toLowerCase().includes(q) ||
        (t.member?.name || 'umum').toLowerCase().includes(q) ||
        (t.transport_via || '').toLowerCase().includes(q)
    );
  }, [initialTariffs, search]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  /* Memanggil Server Action createTariff (POST -> tabel tariffs) lalu menutup modal & refresh data tabel. */
  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await createTariff({
        member_id: memberId || null,
        origin_city: originCity,
        destination_city: destinationCity,
        service_type: serviceType,
        transport_via: transportVia,
        rate_per_kg: Number(ratePerKg || 0),
        rate_per_cbm: Number(ratePerCbm || 0),
        min_charge_kg: Number(minChargeKg || 0),
        estimated_days: estimatedDays,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan tarif.');
        return;
      }
      setDestinationCity('');
      setRatePerKg('');
      setRatePerCbm('');
      setShowAddModal(false);
      setSuccessMsg('Tarif rute berhasil ditambahkan.');
      router.refresh();
    });
  };

  /* Memanggil Server Action deleteTariff (DELETE -> tabel tariffs) setelah konfirmasi lewat ConfirmModal. */
  const executeDelete = () => {
    if (!deleteTargetId) return;
    const id = deleteTargetId;
    startTransition(async () => {
      const res = await deleteTariff(id);
      setDeleteTargetId(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menghapus tarif.');
        return;
      }
      router.refresh();
    });
  };

  /* Memanggil Server Action checkMemberCreditLimit (GET live unpaid STT vs credit_limit member). */
  const handleCheckCredit = () => {
    if (!checkMemberId) return;
    startTransition(async () => {
      const res = await checkMemberCreditLimit(
        checkMemberId,
        Number(checkBillAmount || 0)
      );
      setCreditResult(res);
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header + Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Master Tarif Rute &amp; Kontrol Limit Piutang
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              PRO 1
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola tarif umum &amp; kontrak khusus member (auto-fill di form STT) serta pengecekan plafon kredit member.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCreditResult(null);
              setShowCreditModal(true);
            }}
            className="h-8 px-3 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Cek Limit Piutang</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowAddModal(true);
            }}
            className="h-8 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Tarif Rute</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {/* Full-Width Table Master Tarif */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-bold text-gray-900">
            Daftar Tarif Aktif ({filtered.length} rute)
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kota / member / moda..."
              className="h-8 pl-8 pr-3 text-xs border border-slate-300 rounded-md w-full sm:w-64"
            />
          </div>
        </div>
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-bold">Rute (Asal → Tujuan)</th>
                <th className="px-3 py-2 text-left font-bold">Segmentasi</th>
                <th className="px-3 py-2 text-left font-bold">Layanan / Via</th>
                <th className="px-3 py-2 text-right font-bold">Tarif / Kg</th>
                <th className="px-3 py-2 text-right font-bold">Tarif / CBM</th>
                <th className="px-3 py-2 text-right font-bold">Min. Kg</th>
                <th className="px-3 py-2 text-left font-bold">Estimasi</th>
                <th className="px-3 py-2 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Belum ada data tarif. Klik &ldquo;Tambah Tarif Rute&rdquo; di pojok kanan atas.
                  </td>
                </tr>
              ) : (
                paginated.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-gray-900">
                      {t.origin_city} → {t.destination_city}
                    </td>
                    <td className="px-3 py-2">
                      {t.member ? (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px]">
                          {t.member.name}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                          Umum
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {t.service_type} ({t.transport_via})
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-gray-900">
                      {formatRupiah(t.rate_per_kg)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">
                      {formatRupiah(t.rate_per_cbm)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-600">
                      {t.min_charge_kg} Kg
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {t.estimated_days || '-'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(t.id)}
                        disabled={isPending}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="Hapus Tarif"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
          totalItems={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Modal Tambah Tarif Rute */}
      {showAddModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                  <Tag className="w-4 h-4 text-amber-400" />
                  <span>Tambah Tarif Rute Baru</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Berlaku Untuk
                  </label>
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    <option value="">Tarif Umum (Semua Customer)</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        Khusus: {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kota Asal *
                    </label>
                    <input
                      type="text"
                      required
                      list="pro-regions-list"
                      value={originCity}
                      onChange={(e) => setOriginCity(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kota Tujuan *
                    </label>
                    <input
                      type="text"
                      required
                      list="pro-regions-list"
                      placeholder="Misal: Makassar / Ambon"
                      value={destinationCity}
                      onChange={(e) => setDestinationCity(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <datalist id="pro-regions-list">
                  {regions.map((r, idx) => (
                    <option key={`${r.city}-${idx}`} value={r.city} />
                  ))}
                </datalist>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Layanan
                    </label>
                    <select
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="Port to Door">Port to Door</option>
                      <option value="Door to Door">Door to Door</option>
                      <option value="Port to Port">Port to Port</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Via / Moda
                    </label>
                    <select
                      value={transportVia}
                      onChange={(e) => setTransportVia(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="Laut">Laut</option>
                      <option value="Darat">Darat</option>
                      <option value="Udara">Udara</option>
                      <option value="Container">Container</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tarif / Kg (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={ratePerKg}
                      onChange={(e) => setRatePerKg(e.target.value)}
                      placeholder="5500"
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tarif / CBM (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={ratePerCbm}
                      onChange={(e) => setRatePerCbm(e.target.value)}
                      placeholder="650000"
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Min. Charge (Kg)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={minChargeKg}
                      onChange={(e) => setMinChargeKg(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Estimasi
                    </label>
                    <input
                      type="text"
                      value={estimatedDays}
                      onChange={(e) => setEstimatedDays(e.target.value)}
                      placeholder="4-6 hari"
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-9 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Simpan Tarif</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Simulator Cek Limit Piutang */}
      {showCreditModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
                  <Calculator className="w-4 h-4 text-amber-400" />
                  <span>Cek Limit Piutang Member (Live)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreditModal(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Pilih Member Korporat
                  </label>
                  <select
                    value={checkMemberId}
                    onChange={(e) => setCheckMemberId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (Limit: {formatRupiah(m.credit_limit)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Simulasi Nilai STT Baru (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={checkBillAmount}
                    onChange={(e) => setCheckBillAmount(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCheckCredit}
                  disabled={isPending || !checkMemberId}
                  className="w-full h-9 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Validasi Plafon Kredit</span>
                </button>

                {creditResult && (
                  <div
                    className={`p-3 rounded-md border text-xs space-y-1 ${
                      creditResult.exceeded
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      {creditResult.exceeded ? (
                        <>
                          <ShieldAlert className="w-4 h-4 text-rose-600" />
                          MELEBIHI LIMIT PIUTANG!
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          AMAN — Dalam Batas Kredit
                        </>
                      )}
                    </div>
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>Plafon Kredit:</span>
                      <span>{formatRupiah(creditResult.creditLimit)}</span>
                    </div>
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>Piutang Unpaid Saat Ini:</span>
                      <span>{formatRupiah(creditResult.currentUnpaid)}</span>
                    </div>
                    <div className="flex justify-between font-mono text-[11px] font-bold border-t border-current/20 pt-1">
                      <span>Proyeksi Total:</span>
                      <span>{formatRupiah(creditResult.projectedBalance)}</span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreditModal(false)}
                    className="h-8 px-3 rounded-md border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={Boolean(deleteTargetId)}
        title="Hapus Tarif Rute Ini?"
        description="Tarif rute akan dihapus dari daftar Master Tarif. STT yang sudah diterbitkan sebelumnya tidak akan terpengaruh."
        confirmLabel="Ya, Hapus Tarif"
        variant="danger"
        loading={isPending}
        onConfirm={executeDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
