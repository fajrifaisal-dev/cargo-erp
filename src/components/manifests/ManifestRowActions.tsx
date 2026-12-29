'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Clock,
  Eye,
  History,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  RotateCcw,
  Ship,
  Trash2,
  CheckCircle2,
  PackageCheck,
  X,
} from 'lucide-react';
import {
  deleteManifestPermanently,
  getManifestActivityLogs,
  restoreManifest,
  softDeleteManifest,
  updateManifestStatus,
} from '@/app/actions/manifests';
import { EntityActivityLog, ManifestShipment } from '@/types/database';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

type ManifestStatus = ManifestShipment['status'];

interface ManifestRowActionsProps {
  manifestId: string;
  manifestNumber: string;
  currentStatus: ManifestStatus;
  isDeleted?: boolean;
}

const MANIFEST_STATUS_OPTIONS: ReadonlyArray<{
  val: ManifestStatus;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    val: 'Transit',
    label: 'Transit (Berangkat)',
    desc: 'Kapal / armada sedang dalam perjalanan',
    icon: Ship,
  },
  {
    val: 'Arrived',
    label: 'Arrived (Tiba Pelabuhan)',
    desc: 'Semua STT di DM ini otomatis jadi Tiba Pelabuhan',
    icon: CheckCircle2,
  },
  {
    val: 'Completed',
    label: 'Completed (Selesai)',
    desc: 'Proses bongkar & serah terima DM selesai',
    icon: PackageCheck,
  },
];

/* Menu Aksi Terpadu per Baris Daftar Muat (/manifests) dengan 1 tombol dropdown portaled konsisten dengan Daftar STT. */
export function ManifestRowActions({
  manifestId,
  manifestNumber,
  currentStatus,
  isDeleted = false,
}: ManifestRowActionsProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [logs, setLogs] = useState<EntityActivityLog[]>([]);

  const openHistoryModal = async () => {
    setMenuOpen(false);
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const data = await getManifestActivityLogs(manifestId);
      setLogs(data);
    } finally {
      setHistoryLoading(false);
    }
  };
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [hardDeleteConfirmOpen, setHardDeleteConfirmOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] =
    useState<ManifestStatus>(currentStatus);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
      const menuWidth = 210;
      const estimatedHeight = 160;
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

  const handleConfirmStatus = () => {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await updateManifestStatus(manifestId, selectedStatus);
        setConfirmOpen(false);
        setStatusModalOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setConfirmOpen(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memperbarui status manifest.'
        );
      }
    });
  };

  const handleSoftDelete = () => {
    startTransition(async () => {
      try {
        await softDeleteManifest(manifestId);
        setDeleteConfirmOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setDeleteConfirmOpen(false);
        alert(
          err instanceof Error
            ? err.message
            : 'Gagal menghapus Daftar Muat.'
        );
      }
    });
  };

  const handleRestore = () => {
    startTransition(async () => {
      try {
        await restoreManifest(manifestId);
        router.refresh();
      } catch (err: unknown) {
        alert(
          err instanceof Error
            ? err.message
            : 'Gagal memulihkan Daftar Muat.'
        );
      }
    });
  };

  const handleHardDelete = () => {
    startTransition(async () => {
      try {
        await deleteManifestPermanently(manifestId);
        setHardDeleteConfirmOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setHardDeleteConfirmOpen(false);
        alert(
          err instanceof Error
            ? err.message
            : 'Gagal menghapus permanen Daftar Muat.'
        );
      }
    });
  };

  if (isDeleted) {
    return (
      <>
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={isPending}
            onClick={handleRestore}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Pulihkan</span>
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => setHardDeleteConfirmOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Permanen</span>
          </button>
        </div>

        <ConfirmModal
          open={hardDeleteConfirmOpen}
          title="Hapus Permanen Daftar Muat?"
          description={`Manifest ${manifestNumber} akan dihapus permanen dari database dan tidak dapat dikembalikan lagi.`}
          confirmLabel="Ya, Hapus Permanen"
          cancelLabel="Batal"
          variant="danger"
          loading={isPending}
          onCancel={() => setHardDeleteConfirmOpen(false)}
          onConfirm={handleHardDelete}
        />
      </>
    );
  }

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

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[95] w-52 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs text-gray-800"
          >
            <Link
              href={`/manifests/${manifestId}`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>Detail &amp; Muat STT</span>
            </Link>
            <Link
              href={`/manifests/${manifestId}/edit`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Pencil className="w-3.5 h-3.5 text-amber-600" />
              <span>Edit Daftar Muat</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setSelectedStatus(currentStatus);
                setErrorMsg(null);
                setStatusModalOpen(true);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-brand-soft/60 text-brand font-bold text-left"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Update Status DM</span>
            </button>

            <button
              type="button"
              onClick={openHistoryModal}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold text-left"
            >
              <History className="w-3.5 h-3.5 text-indigo-600" />
              <span>Riwayat Manifest</span>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <Link
              href={`/manifests/${manifestId}/print`}
              target="_blank"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Printer className="w-3.5 h-3.5 text-brand" />
              <span>Cetak Daftar Muat (DM)</span>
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

      {/* Modal Update Status DM */}
      {statusModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-brand" />
                    Update Status Manifest (DM)
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {manifestNumber} • Saat ini: <strong>{currentStatus}</strong>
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

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2 text-xs">
                {MANIFEST_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setSelectedStatus(opt.val)}
                    className={`w-full flex items-start gap-2.5 p-3 rounded-xl border text-left transition-colors ${
                      selectedStatus === opt.val
                        ? 'bg-brand-soft border-brand-soft text-brand font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <opt.icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <div>
                      <div>{opt.label}</div>
                      <div className="text-[10px] font-normal text-slate-500">
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                ))}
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
                  onClick={() => setConfirmOpen(true)}
                  disabled={isPending}
                  className="px-4 h-9 rounded-xl bg-brand font-bold text-xs disabled:opacity-50"
                >
                  Lanjut Konfirmasi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Riwayat Aktivitas Manifest */}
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
                    Riwayat Aktivitas Manifest
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {manifestNumber} • Status saat ini: <strong>{currentStatus}</strong>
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
                    <span>Memuat riwayat manifest...</span>
                  </div>
                ) : logs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Belum ada riwayat aktivitas tercatat untuk manifest ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {logs.map((log) => {
                      const badgeClass =
                        log.new_status === 'STT Dicabut'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : log.new_status === 'STT Dimuat'
                          ? 'bg-sky-50 text-sky-700 border border-sky-200'
                          : log.new_status === 'Completed' || log.new_status === 'Arrived'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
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

              <div className="flex items-center justify-end pt-3 border-t border-slate-100 flex-shrink-0">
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

      <ConfirmModal
        open={confirmOpen}
        title="Konfirmasi Update Status DM"
        description={`Ubah status Manifest ${manifestNumber} dari "${currentStatus}" menjadi "${selectedStatus}"?${
          selectedStatus === 'Arrived'
            ? ' Seluruh STT di dalam manifest ini akan otomatis berubah menjadi Tiba Pelabuhan.'
            : ''
        }`}
        confirmLabel="Ya, Perbarui Status"
        cancelLabel="Kembali"
        variant="primary"
        loading={isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmStatus}
      />

      <ConfirmModal
        open={deleteConfirmOpen}
        title="Hapus Daftar Muat ke Tong Sampah?"
        description={`Manifest ${manifestNumber} akan dipindahkan ke Tong Sampah. Semua STT yang masih terikat di dalamnya akan otomatis dilepas kembali ke status Pending agar tetap bisa dimuat ke DM lain.`}
        confirmLabel="Ya, Hapus ke Tong Sampah"
        cancelLabel="Batal"
        variant="danger"
        loading={isPending}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleSoftDelete}
      />
    </>
  );
}
