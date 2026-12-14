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
  Lock,
  Unlock,
  Ban,
  X,
} from 'lucide-react';
import {
  cancelInvoice,
  getInvoiceActivityLogs,
  toggleInvoiceLock,
} from '@/app/actions/invoices';
import { EntityActivityLog, Invoice } from '@/types/database';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

interface InvoiceRowActionsProps {
  invoiceId: string;
  invoiceNumber: string;
  status: Invoice['status'];
  paidAmount: number;
  isLocked: boolean;
  canManageInvoices: boolean;
  isMasterAdmin: boolean;
}

/* Menu Aksi Terpadu per Baris Daftar Invoice (/invoices) dengan 1 tombol dropdown portaled konsisten dengan Daftar STT. */
export function InvoiceRowActions({
  invoiceId,
  invoiceNumber,
  status,
  paidAmount,
  isLocked,
  canManageInvoices,
  isMasterAdmin,
}: InvoiceRowActionsProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [logs, setLogs] = useState<EntityActivityLog[]>([]);
  const [isPending, startTransition] = useTransition();

  const openHistoryModal = async () => {
    setMenuOpen(false);
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const data = await getInvoiceActivityLogs(invoiceId);
      setLogs(data);
    } finally {
      setHistoryLoading(false);
    }
  };

  const isUnpaidZero = status === 'Unpaid' && Number(paidAmount || 0) === 0;
  const isEditable = canManageInvoices && isUnpaidZero && !isLocked;
  const canLock = canManageInvoices && isUnpaidZero && !isLocked;
  const canUnlock = isMasterAdmin && isUnpaidZero && isLocked;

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
      const estimatedHeight = 220;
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

  const handleConfirmLockToggle = () => {
    startTransition(async () => {
      await toggleInvoiceLock(invoiceId, !isLocked);
      setLockConfirmOpen(false);
      router.refresh();
    });
  };

  const handleConfirmCancel = () => {
    startTransition(async () => {
      await cancelInvoice(invoiceId);
      setCancelConfirmOpen(false);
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

      {menuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[95] w-52 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs text-gray-800"
          >
            <Link
              href={`/invoices/${invoiceId}`}
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>Detail &amp; Catat Bayar</span>
            </Link>

            {isEditable && (
              <Link
                href={`/invoices/${invoiceId}/edit`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
              >
                <Pencil className="w-3.5 h-3.5 text-brand" />
                <span>Edit Invoice (STT / PPN)</span>
              </Link>
            )}

            {(canLock || canUnlock) && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setLockConfirmOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-amber-50 text-amber-800 font-semibold text-left"
              >
                {isLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Kunci Invoice</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Kunci Invoice</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={openHistoryModal}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold text-left"
            >
              <History className="w-3.5 h-3.5 text-indigo-600" />
              <span>Riwayat Invoice</span>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <Link
              href={`/invoices/${invoiceId}/print`}
              target="_blank"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 font-semibold"
            >
              <Printer className="w-3.5 h-3.5 text-brand" />
              <span>Cetak Invoice (PDF)</span>
            </Link>

            {isEditable && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setCancelConfirmOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-rose-50 text-rose-600 font-semibold text-left"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Batalkan Invoice</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}

      {/* Modal Riwayat Aktivitas Invoice */}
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
                    Riwayat Aktivitas Invoice
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {invoiceNumber} • Status saat ini: <strong>{status}</strong>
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
                    <span>Memuat riwayat invoice...</span>
                  </div>
                ) : logs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Belum ada riwayat aktivitas tercatat untuk invoice ini.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {logs.map((log) => {
                      const badgeClass =
                        log.new_status === 'Invoice Diedit' || log.new_status === 'Invoice Dikunci'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : log.new_status.startsWith('Pembayaran:')
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : log.new_status === 'Invoice Dibatalkan'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : log.new_status === 'Kunci Invoice Dibuka'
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
        open={lockConfirmOpen}
        title={isLocked ? 'Buka Kunci Invoice?' : 'Kunci Invoice Ini?'}
        description={
          isLocked
            ? `Membuka kunci Invoice ${invoiceNumber} akan mengizinkan kembali Edit atau Pembatalan selama belum ada pembayaran masuk.`
            : `Mengunci Invoice ${invoiceNumber} akan mencegah siapa pun mengubah atau membatalkan invoice ini sampai Master Admin membukanya kembali.`
        }
        confirmLabel={isLocked ? 'Ya, Buka Kunci' : 'Ya, Kunci Invoice'}
        cancelLabel="Batal"
        variant="primary"
        loading={isPending}
        onCancel={() => setLockConfirmOpen(false)}
        onConfirm={handleConfirmLockToggle}
      />

      <ConfirmModal
        open={cancelConfirmOpen}
        title="Batalkan Invoice Ini?"
        description={`Invoice ${invoiceNumber} akan ditandai Cancelled dan seluruh resi STT di dalamnya akan otomatis dilepas agar bisa ditagihkan kembali.`}
        confirmLabel="Ya, Batalkan Invoice"
        cancelLabel="Kembali"
        variant="danger"
        loading={isPending}
        onCancel={() => setCancelConfirmOpen(false)}
        onConfirm={handleConfirmCancel}
      />
    </>
  );
}
