'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Eye,
  Pencil,
  RefreshCw,
  History,
  Printer,
  Tag,
  Trash2,
  Truck,
  Ship,
  CheckCircle2,
  PackageCheck,
  Clock,
  Loader2,
  Upload,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  getShipmentStatusLogs,
  softDeleteShipment,
  updateShipmentStatus,
} from '@/app/actions/shipments';
import { Shipment, ShipmentStatusLog } from '@/types/database';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

type ShipmentStatus = Shipment['shipment_status'];

interface ShipmentRowActionsProps {
  shipmentId: string;
  receiptNumber: string;
  currentStatus: ShipmentStatus;
  receivedDate: string | null;
  receiverPerson: string | null;
  podPhotoUrl: string | null;
}

const STATUS_OPTIONS: ReadonlyArray<{
  val: ShipmentStatus;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { val: 'Pending', label: 'Pending Gudang', icon: Truck },
  { val: 'Muat Kapal', label: 'Muat Kapal', icon: Ship },
  { val: 'Tiba Pelabuhan', label: 'Tiba Pelabuhan', icon: CheckCircle2 },
  { val: 'Diterima Cabang', label: 'Diterima (POD)', icon: PackageCheck },
];

/*
 * Menu Aksi Terpadu per Baris di Daftar STT (/shipments):
 * - Menggabungkan seluruh aksi (Lihat Detail, Edit, Update Status, Riwayat Status, Cetak STT, Cetak Thermal, Hapus) ke dalam 1 dropdown menu portaled agar tabel rapi & tidak terpotong scroll.
 * - Menyediakan Modal Update Status (dengan langkah konfirmasi) dan Modal Riwayat Status (Audit Log) langsung dari daftar STT.
 */
export function ShipmentRowActions({
  shipmentId,
  receiptNumber,
  currentStatus,
  receivedDate,
  receiverPerson,
  podPhotoUrl,
}: ShipmentRowActionsProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  // Modal Update Status + Konfirmasi
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] =
    useState<ShipmentStatus>(currentStatus);
  const [receiver, setReceiver] = useState(receiverPerson || '');
  const [date, setDate] = useState(
    receivedDate || new Date().toISOString().slice(0, 10)
  );
  const [photoUrl, setPhotoUrl] = useState(podPhotoUrl || '');
  const [statusError, setStatusError] = useState<string | null>(null);

  // Modal Riwayat Status (Audit Log)
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [logs, setLogs] = useState<ShipmentStatusLog[]>([]);

  // Modal Konfirmasi Hapus
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [uploadingPod, setUploadingPod] = useState(false);
  const podFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isPending, startTransition] = useTransition();

  const handlePodPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    setUploadingPod(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`/api/shipments/${shipmentId}/pod-photo`, {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal mengunggah foto bukti POD.');
      }
      setPhotoUrl(json.photoUrl);
    } catch (err: unknown) {
      setStatusError(
        err instanceof Error ? err.message : 'Gagal mengunggah foto bukti POD.'
      );
    } finally {
      setUploadingPod(false);
      if (podFileInputRef.current) podFileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    setSelectedStatus(currentStatus);
  }, [currentStatus]);

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const handleScrollOrResize = () => setMenuOpen(false);

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [menuOpen]);

  const toggleMenu = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 216;
      const estimatedHeight = 290;
      const openUpward =
        window.innerHeight - rect.bottom < estimatedHeight &&
        rect.top > estimatedHeight;
      const top = openUpward
        ? Math.max(8, rect.top - estimatedHeight - 4)
        : rect.bottom + 4;
      const left = Math.max(
        8,
        Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth)
      );
      setMenuPos({ top, left });
    }
    setMenuOpen(true);
  };

  const openStatusModal = () => {
    setMenuOpen(false);
    setSelectedStatus(currentStatus);
    setStatusError(null);
    setStatusModalOpen(true);
  };

  const openHistoryModal = async () => {
    setMenuOpen(false);
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const data = await getShipmentStatusLogs(shipmentId);
      setLogs(data);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleConfirmUpdateStatus = () => {
    setStatusError(null);
    startTransition(async () => {
      try {
        await updateShipmentStatus(
          shipmentId,
          selectedStatus,
          selectedStatus === 'Diterima Cabang'
            ? {
                received_date: date,
                receiver_person: receiver,
                pod_photo_url: photoUrl || undefined,
              }
            : undefined
        );
        setConfirmStatusOpen(false);
        setStatusModalOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setConfirmStatusOpen(false);
        setStatusError(
          err instanceof Error ? err.message : 'Gagal memperbarui status STT.'
        );
      }
    });
  };

  const handleConfirmDelete = () => {
    startTransition(async () => {
      await softDeleteShipment(shipmentId);
      setDeleteConfirmOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 border border-slate-200 text-xs font-bold transition-colors"
      >
        <span>Aksi</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
            menuOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Portaled Dropdown Option List */}
      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[95] w-54 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs text-gray-800"
          >
            <Link
              href={`/shipments/${shipmentId}`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>Lihat Detail Resi</span>
            </Link>
            <Link
              href={`/shipments/${shipmentId}/edit`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Pencil className="w-3.5 h-3.5 text-slate-500" />
              <span>Edit Data STT</span>
            </Link>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              onClick={openStatusModal}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-brand-soft/60 text-brand font-bold text-left"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Update Status</span>
            </button>
            <button
              type="button"
              onClick={openHistoryModal}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 text-gray-800 font-semibold text-left"
            >
              <History className="w-3.5 h-3.5 text-indigo-600" />
              <span>Riwayat Status (Log)</span>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <Link
              href={`/shipments/${shipmentId}/print`}
              target="_blank"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Printer className="w-3.5 h-3.5 text-brand" />
              <span>Cetak STT (Setengah A4)</span>
            </Link>
            <Link
              href={`/shipments/${shipmentId}/print-thermal`}
              target="_blank"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Tag className="w-3.5 h-3.5 text-sky-600" />
              <span>Cetak Label Thermal QR</span>
            </Link>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setDeleteConfirmOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-rose-50 text-rose-600 font-semibold text-left"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus ke Tong Sampah</span>
            </button>
          </div>,
          document.body
        )}

      {/* Modal Update Status */}
      {statusModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-brand" />
                    Update Status STT
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    #{receiptNumber} • Saat ini: <strong>{currentStatus}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-gray-900 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {statusError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {statusError}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">
                    Pilih Status Baru
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STATUS_OPTIONS.map((s) => (
                      <button
                        key={s.val}
                        type="button"
                        onClick={() => setSelectedStatus(s.val)}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-colors ${
                          selectedStatus === s.val
                            ? 'bg-brand-soft border-brand-soft text-brand font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <s.icon className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedStatus === 'Diterima Cabang' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 mt-2">
                    <div className="font-bold text-brand text-[11px]">
                      Data Bukti Penerimaan Barang (POD)
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">
                        Nama Orang yang Menerima
                      </label>
                      <input
                        type="text"
                        value={receiver}
                        onChange={(e) => setReceiver(e.target.value)}
                        placeholder="Misal: Bapak Budi (Gudang)"
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">
                        Tanggal Diterima
                      </label>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1">
                        Upload Foto POD / Tanda Terima (Opsional · JPG/PNG/WEBP/PDF)
                      </label>
                      <input
                        ref={podFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handlePodPhotoUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingPod}
                          onClick={() => podFileInputRef.current?.click()}
                          className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {uploadingPod ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {uploadingPod
                              ? 'Mengunggah...'
                              : photoUrl
                              ? 'Ganti Foto POD'
                              : 'Pilih Foto POD'}
                          </span>
                        </button>
                        {photoUrl && (
                          <>
                            <a
                              href={photoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Lihat Foto</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setPhotoUrl('')}
                              className="text-[11px] font-semibold text-rose-600 hover:underline px-1"
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </div>
                      {photoUrl && !photoUrl.toLowerCase().includes('.pdf') && (
                        <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 bg-white max-h-32">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photoUrl}
                            alt="Preview Foto POD"
                            className="w-full h-32 object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 font-semibold text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStatusOpen(true)}
                  disabled={isPending || uploadingPod}
                  className="px-4 h-9 rounded-xl bg-brand font-bold text-xs disabled:opacity-50"
                >
                  Lanjut Konfirmasi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Konfirmasi Update Status */}
      <ConfirmModal
        open={confirmStatusOpen}
        title="Konfirmasi Update Status STT"
        description={`Ubah status Resi #${receiptNumber} dari "${currentStatus}" menjadi "${selectedStatus}"? Perubahan ini akan otomatis tercatat di Riwayat Status (Audit Log).`}
        confirmLabel="Ya, Perbarui Status"
        cancelLabel="Kembali"
        variant="primary"
        loading={isPending}
        onCancel={() => setConfirmStatusOpen(false)}
        onConfirm={handleConfirmUpdateStatus}
      />

      {/* Modal Riwayat Status (Audit Log) */}
      {historyModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
            onClick={() => setHistoryModalOpen(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-600" />
                    Riwayat Aktivitas & Status STT
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    #{receiptNumber} • Status saat ini: <strong>{currentStatus}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-gray-900 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 pr-1">
                {historyLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-brand" />
                    <span>Memuat riwayat status...</span>
                  </div>
                ) : logs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Belum ada riwayat perubahan status tercatat untuk resi ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {logs.map((log) => {
                      const badgeClass =
                        log.new_status === 'Data STT Diedit'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : log.new_status.startsWith('Pembayaran:')
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : log.new_status.includes('Dihapus') ||
                            log.new_status.includes('Dibatalkan')
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : log.new_status.includes('Dipulihkan')
                          ? 'bg-sky-50 text-sky-700 border border-sky-200'
                          : 'bg-brand-soft text-brand';

                      return (
                        <div
                          key={log.id}
                          className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-bold text-gray-900">
                              {log.previous_status && (
                                <>
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 text-slate-700 text-[10px]">
                                    {log.previous_status}
                                  </span>
                                  <span className="text-slate-400">→</span>
                                </>
                              )}
                              <span className={`px-2 py-0.5 rounded-lg text-[10px] ${badgeClass}`}>
                                {log.new_status}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 tabular-nums">
                              <Clock className="w-3 h-3" />
                              {new Intl.DateTimeFormat('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              }).format(new Date(log.created_at))}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Oleh:{' '}
                            <span className="font-bold text-gray-800">
                              {log.changed_by_name}
                            </span>
                          </div>
                          {log.notes && (
                            <div className="text-[11px] text-slate-500 italic">
                              &ldquo;{log.notes}&rdquo;
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryModalOpen(false);
                    openStatusModal();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-brand-soft text-brand border border-brand-soft font-bold text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Update Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="px-4 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 font-semibold text-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Konfirmasi Hapus ke Tong Sampah */}
      <ConfirmModal
        open={deleteConfirmOpen}
        title="Pindahkan ke Tong Sampah?"
        description={`Resi #${receiptNumber} akan dipindahkan ke Tong Sampah dan masih dapat dipulihkan kembali sewaktu-waktu.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        loading={isPending}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
