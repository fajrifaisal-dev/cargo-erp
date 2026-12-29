'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Invoice, Member, Shipment } from '@/types/database';
import { createInvoice, updateInvoice } from '@/app/actions/invoices';
import { formatRupiah, formatDateIndo } from '@/lib/utils';
import { ArrowLeft, Save, Receipt, Search, X } from 'lucide-react';
import Link from 'next/link';
import { TablePagination } from '@/components/ui/TablePagination';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

interface CreateInvoiceFormProps {
  members: Member[];
  unbilledShipments: Shipment[];
  initialInvoice?: Invoice;
}

/*
 * Form Buat & Edit Invoice Penagihan Member:
 * - Mendukung mode Create dan Edit (ketika initialInvoice diberikan pada invoice Unpaid).
 * - Dilengkapi pencarian (Search) dan Pagination pada tabel pilih Resi STT agar tetap ringan meski resi ratusan.
 * - Mendukung Potongan/Diskon serta opsi PPN (%) opsional (default 1.1%).
 */
export function CreateInvoiceForm({
  members,
  unbilledShipments,
  initialInvoice,
}: CreateInvoiceFormProps) {
  const isEdit = Boolean(initialInvoice);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [memberId, setMemberId] = useState(
    initialInvoice?.member_id || members[0]?.id || ''
  );
  const [selectedShipmentIds, setSelectedShipmentIds] = useState<string[]>(
    initialInvoice?.shipments?.map((s) => s.id) || []
  );
  const [dueDate, setDueDate] = useState(initialInvoice?.due_date || '');
  const [discountAmount, setDiscountAmount] = useState<number>(
    Number(initialInvoice?.discount_amount || 0)
  );
  const [taxEnabled, setTaxEnabled] = useState<boolean>(
    Boolean(initialInvoice?.tax_enabled || Number(initialInvoice?.tax_amount || 0) > 0)
  );
  const [taxRate, setTaxRate] = useState<string>(
    initialInvoice?.tax_rate != null && Number(initialInvoice.tax_rate) > 0
      ? String(initialInvoice.tax_rate)
      : '1.1'
  );
  const [notes, setNotes] = useState(initialInvoice?.notes || '');

  // Filter Search & Pagination untuk Tabel Pilih Resi STT
  const [sttSearch, setSttSearch] = useState('');
  const [showAllUnbilled, setShowAllUnbilled] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const selectedMember = members.find((m) => m.id === memberId);

  const normalizeName = (val?: string | null) =>
    (val || '').trim().replace(/\s+/g, ' ').toLowerCase();

  const allUnbilledPool = useMemo(
    () =>
      unbilledShipments.filter(
        (s) => !s.invoice_id || (isEdit && s.invoice_id === initialInvoice?.id)
      ),
    [unbilledShipments, isEdit, initialInvoice?.id]
  );

  const unbilledCountByMember = useMemo(() => {
    const map = new Map<string, number>();
    const memberIdByName = new Map<string, string>();
    for (const m of members) {
      const key = normalizeName(m.name);
      if (key) memberIdByName.set(key, m.id);
    }
    for (const s of allUnbilledPool) {
      const matchedIds = new Set<string>();
      if (s.member_id) matchedIds.add(s.member_id);
      const senderMatch = memberIdByName.get(normalizeName(s.sender_name));
      if (senderMatch) matchedIds.add(senderMatch);
      const receiverMatch = memberIdByName.get(normalizeName(s.receiver_name));
      if (receiverMatch) matchedIds.add(receiverMatch);
      for (const id of matchedIds) {
        map.set(id, (map.get(id) || 0) + 1);
      }
    }
    return map;
  }, [allUnbilledPool, members]);

  const memberOptions = useMemo(
    () =>
      members.map((m) => {
        const count = unbilledCountByMember.get(m.id) || 0;
        return {
          value: m.id,
          label: m.name,
          subLabel: `${count > 0 ? `${count} STT siap tagih • ` : ''}TOP ${m.payment_term_days} hr${m.phone ? ` • ${m.phone}` : ''}`,
        };
      }),
    [members, unbilledCountByMember]
  );

  const availableShipments = useMemo(() => {
    if (showAllUnbilled) return allUnbilledPool;
    const memberNameKey = normalizeName(selectedMember?.name);
    return allUnbilledPool.filter((s) => {
      if (isEdit && s.invoice_id === initialInvoice?.id) return true;
      if (s.member_id === memberId) return true;
      if (memberNameKey) {
        if (normalizeName(s.sender_name) === memberNameKey) return true;
        if (normalizeName(s.receiver_name) === memberNameKey) return true;
      }
      return false;
    });
  }, [
    allUnbilledPool,
    showAllUnbilled,
    selectedMember?.name,
    memberId,
    isEdit,
    initialInvoice?.id,
  ]);

  const filteredShipments = useMemo(() => {
    const q = sttSearch.trim().toLowerCase();
    if (!q) return availableShipments;
    return availableShipments.filter((s) => {
      const hay = [
        s.receipt_number,
        s.sender_name,
        s.receiver_name,
        s.destination_city,
        s.goods_description,
        s.ref_number || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [availableShipments, sttSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredShipments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedShipments = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredShipments.slice(start, start + pageSize);
  }, [filteredShipments, safePage, pageSize]);

  const toggleSelect = (id: string) => {
    setSelectedShipmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filteredShipments.length > 0 &&
    filteredShipments.every((s) => selectedShipmentIds.includes(s.id));

  const toggleSelectFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredShipments.map((s) => s.id));
      setSelectedShipmentIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const next = new Set(selectedShipmentIds);
      filteredShipments.forEach((s) => next.add(s.id));
      setSelectedShipmentIds(Array.from(next));
    }
  };

  const selectedShipments = availableShipments.filter((s) =>
    selectedShipmentIds.includes(s.id)
  );

  const subtotal = selectedShipments.reduce(
    (sum, s) => sum + Number(s.total_bill || 0),
    0
  );
  const dpp = Math.max(0, subtotal - Number(discountAmount || 0));
  const parsedTaxRate = taxEnabled ? Math.max(0, Number(taxRate || 0)) : 0;
  const taxAmount = taxEnabled ? Math.round((dpp * parsedTaxRate) / 100) : 0;
  const total = dpp + taxAmount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!memberId) {
      setErrorMsg('Pilih member langganan');
      return;
    }

    if (selectedShipmentIds.length === 0) {
      setErrorMsg('Pilih minimal satu resi STT untuk ditagihkan');
      return;
    }

    startTransition(async () => {
      try {
        if (isEdit && initialInvoice) {
          await updateInvoice(initialInvoice.id, {
            shipment_ids: selectedShipmentIds,
            discount_amount: Number(discountAmount || 0),
            tax_enabled: taxEnabled,
            tax_rate: parsedTaxRate,
            due_date: dueDate || undefined,
            notes: notes.trim() || undefined,
          });
          router.push(`/invoices/${initialInvoice.id}`);
          router.refresh();
        } else {
          const inv = await createInvoice({
            member_id: memberId,
            shipment_ids: selectedShipmentIds,
            discount_amount: Number(discountAmount || 0),
            tax_enabled: taxEnabled,
            tax_rate: parsedTaxRate,
            due_date: dueDate || undefined,
            notes: notes.trim() || undefined,
          });
          router.push(`/invoices/${inv.id}`);
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEdit
            ? 'Gagal memperbarui invoice'
            : 'Gagal membuat invoice'
        );
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-4xl mx-auto text-xs">
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
          {errorMsg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-3xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Link
            href={isEdit && initialInvoice ? `/invoices/${initialInvoice.id}` : '/invoices'}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <span className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-brand" />
              {isEdit && initialInvoice
                ? `Edit Invoice ${initialInvoice.invoice_number}`
                : 'Buat Faktur Penagihan Member Baru'}
            </span>
            {isEdit && (
              <div className="text-[11px] text-slate-500">
                Tambah/lepas resi STT, sesuaikan diskon, PPN, atau jatuh tempo selama status masih Unpaid.
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={selectedShipmentIds.length === 0 || isPending}
          className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-brand font-bold transition-colors shadow-sm disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>
            {isPending
              ? 'Menyimpan...'
              : isEdit
              ? 'Simpan Perubahan Invoice'
              : 'Terbitkan Invoice'}
          </span>
        </button>
      </div>

      {/* Section 1 */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="text-brand font-bold uppercase text-xs pb-2 border-b border-slate-100">
          1. Member &amp; Jatuh Tempo
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Nama Member
            </label>
            {isEdit ? (
              <div className="h-9 px-3 bg-slate-100 border border-slate-200 rounded-xl text-gray-800 flex items-center font-semibold truncate">
                {selectedMember?.name || '-'}
              </div>
            ) : (
              <SearchableSelect
                options={memberOptions}
                value={memberId}
                onChange={(nextId) => {
                  setMemberId(nextId);
                  setSelectedShipmentIds([]);
                  setSttSearch('');
                  setPage(1);
                }}
                placeholder="Cari & pilih nama member..."
                searchPlaceholder="Ketik nama atau nomor HP member..."
              />
            )}
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Termin (TOP)
            </label>
            <div className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-800 flex items-center font-semibold">
              {selectedMember?.payment_term_days || 14} Hari Kerja
            </div>
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Plafon Kredit
            </label>
            <div className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-800 flex items-center font-semibold tabular-nums">
              {formatRupiah(selectedMember?.credit_limit || 0)}
            </div>
          </div>

          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Jatuh Tempo{' '}
              <span className="text-[10px] font-normal text-slate-400">
                (Opsional)
              </span>
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:bg-white focus:border-brand"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Pilih Resi STT (Search + Pagination) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-brand font-bold uppercase text-xs">
              2. Pilih Resi STT yang Ditagihkan ({availableShipments.length} Tersedia)
            </span>
            {selectedShipmentIds.length > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-brand-soft text-brand text-[11px] font-bold">
                {selectedShipmentIds.length} Dipilih
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showAllUnbilled}
                onChange={(e) => {
                  setShowAllUnbilled(e.target.checked);
                  setPage(1);
                }}
                className="w-3.5 h-3.5 rounded accent-brand"
              />
              <span>Tampilkan semua STT belum ditagih ({allUnbilledPool.length})</span>
            </label>

            {availableShipments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectFiltered}
                  className="text-brand hover:underline font-bold text-xs"
                >
                  {allFilteredSelected
                    ? sttSearch
                      ? 'Batalkan Hasil Cari'
                      : 'Batalkan Semua'
                    : sttSearch
                    ? `Pilih Hasil Cari (${filteredShipments.length})`
                    : `Pilih Semua (${availableShipments.length})`}
                </button>
                {selectedShipmentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedShipmentIds([])}
                    className="text-rose-600 hover:underline font-semibold text-xs"
                  >
                    Bersihkan
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Search Input untuk Resi STT */}
        {availableShipments.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={sttSearch}
              onChange={(e) => {
                setSttSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari No. STT, pengirim, penerima, kota tujuan, atau jenis barang..."
              className="w-full h-9 pl-8 pr-8 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-brand"
            />
            {sttSearch && (
              <button
                type="button"
                onClick={() => {
                  setSttSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-gray-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {availableShipments.length === 0 ? (
          <div className="p-8 text-center text-slate-500 space-y-2.5">
            <div>
              Tidak ditemukan resi STT belum ditagih atas nama member ini (baik sebagai Member, Pengirim, maupun Penerima).
            </div>
            {!showAllUnbilled && allUnbilledPool.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowAllUnbilled(true);
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 border border-slate-200 text-xs font-bold transition-colors"
              >
                Tampilkan Semua STT Belum Ditagih ({allUnbilledPool.length} Resi)
              </button>
            )}
          </div>
        ) : filteredShipments.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            Tidak ditemukan resi STT dengan kata kunci &ldquo;{sttSearch}&rdquo;.
          </div>
        ) : (
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[10px] uppercase font-bold">
                  <tr>
                    <th className="p-2.5 w-10 text-center">Pilih</th>
                    <th className="p-2.5">No. STT</th>
                    <th className="p-2.5">Tanggal</th>
                    <th className="p-2.5">Penerima &amp; Tujuan</th>
                    <th className="p-2.5">Barang</th>
                    <th className="p-2.5 text-right">Tagihan STT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedShipments.map((s) => {
                    const isChecked = selectedShipmentIds.includes(s.id);
                    const isAlreadyInThisInvoice =
                      isEdit && s.invoice_id === initialInvoice?.id;
                    return (
                      <tr
                        key={s.id}
                        onClick={() => toggleSelect(s.id)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? 'bg-brand-soft/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className="p-2.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(s.id)}
                          />
                        </td>
                        <td className="p-2.5 font-mono font-bold text-brand whitespace-nowrap">
                          <div>{s.receipt_number}</div>
                          {isAlreadyInThisInvoice && (
                            <span className="inline-block text-[9px] font-sans font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                              Sudah di Invoice ini
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDateIndo(s.booking_date)}
                        </td>
                        <td className="p-2.5">
                          <div className="font-semibold text-gray-900">
                            {s.destination_city}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
                            {s.receiver_name}
                          </div>
                        </td>
                        <td className="p-2.5 text-slate-600 max-w-[180px] truncate">
                          {s.goods_description}
                        </td>
                        <td className="p-2.5 text-right font-bold text-gray-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(s.total_bill)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={safePage}
              pageSize={pageSize}
              totalItems={filteredShipments.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {/* Section 3 */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="text-brand font-bold uppercase text-xs pb-2 border-b border-slate-100">
          3. Total Penagihan, Potongan &amp; PPN
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="min-w-0">
            <label className="block text-slate-600 font-semibold mb-1">
              Catatan Tagihan / Keterangan Transfer
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Tagihan periode awal bulan, pembayaran transfer ke BCA..."
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:bg-white focus:border-brand"
            />
          </div>

          <div className="space-y-2.5 bg-slate-50 p-4 rounded-2xl border border-slate-200 tabular-nums min-w-0">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal ({selectedShipments.length} Resi):</span>
              <span className="text-gray-900 font-bold">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>Potongan / Diskon:</span>
              <input
                type="number"
                min="0"
                value={discountAmount || ''}
                onChange={(e) =>
                  setDiscountAmount(parseFloat(e.target.value) || 0)
                }
                placeholder="0"
                className="w-32 h-8 px-2.5 text-right bg-white border border-slate-200 rounded-xl text-gray-900"
              />
            </div>

            <div className="pt-1.5 border-t border-slate-200/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-slate-700 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxEnabled}
                    onChange={(e) => setTaxEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-brand"
                  />
                  <span>Gunakan PPN</span>
                </label>
                {taxEnabled && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      className="w-20 h-8 px-2 text-right font-mono bg-white border border-slate-300 rounded-xl text-gray-900 font-bold"
                    />
                    <span className="text-slate-600 font-bold">%</span>
                  </div>
                )}
              </div>
              {taxEnabled && (
                <div className="flex justify-between text-slate-600">
                  <span>PPN ({parsedTaxRate}% dari DPP):</span>
                  <span className="text-gray-900 font-semibold">
                    +{formatRupiah(taxAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-extrabold text-brand">
              <span>Total Tagihan Bersih:</span>
              <span>{formatRupiah(total)}</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
