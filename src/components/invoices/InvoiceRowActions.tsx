'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Eye,
  Pencil,
  Printer,
  Lock,
  Unlock,
  Ban,
} from 'lucide-react';
import { cancelInvoice, toggleInvoiceLock } from '@/app/actions/invoices';
import { Invoice } from '@/types/database';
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
  const [isPending, startTransition] = useTransition();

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
