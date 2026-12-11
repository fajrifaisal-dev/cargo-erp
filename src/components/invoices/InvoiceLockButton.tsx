'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Unlock } from 'lucide-react';
import { toggleInvoiceLock } from '@/app/actions/invoices';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

interface InvoiceLockButtonProps {
  invoiceId: string;
  invoiceNumber: string;
  isLocked: boolean;
  canUnlock: boolean;
}

/* Tombol Kunci / Buka Kunci Manual untuk Invoice Unpaid: Finance & Master Admin bisa mengunci; hanya Master Admin yang dapat membuka kunci. */
export function InvoiceLockButton({
  invoiceId,
  invoiceNumber,
  isLocked,
  canUnlock,
}: InvoiceLockButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (isLocked && !canUnlock) {
    return (
      <span
        title="Dikunci manual. Hubungi Master Admin untuk membuka kunci."
        className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold"
      >
        <Lock className="w-3.5 h-3.5" />
        <span>Terkunci</span>
      </span>
    );
  }

  const handleConfirm = () => {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await toggleInvoiceLock(invoiceId, !isLocked);
        setOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setOpen(false);
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memperbarui kunci invoice.'
        );
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={isPending}
        className={
          isLocked
            ? 'flex items-center gap-1.5 px-3 h-9 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold transition-colors disabled:opacity-50'
            : 'flex items-center gap-1.5 px-3 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-colors disabled:opacity-50'
        }
      >
        {isLocked ? (
          <>
            <Unlock className="w-3.5 h-3.5" />
            <span>Buka Kunci</span>
          </>
        ) : (
          <>
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Invoice</span>
          </>
        )}
      </button>

      {errorMsg && (
        <span className="text-[11px] font-semibold text-rose-600">
          {errorMsg}
        </span>
      )}

      <ConfirmModal
        open={open}
        title={isLocked ? 'Buka Kunci Invoice?' : 'Kunci Invoice Ini?'}
        description={
          isLocked
            ? `Membuka kunci Invoice ${invoiceNumber} akan mengizinkan kembali perubahan (Edit / Batalkan) selama belum ada pembayaran masuk.`
            : `Mengunci Invoice ${invoiceNumber} akan mencegah siapa pun mengubah atau membatalkan invoice ini sampai Master Admin membukanya kembali.`
        }
        confirmLabel={isLocked ? 'Ya, Buka Kunci' : 'Ya, Kunci Invoice'}
        cancelLabel="Batal"
        variant="primary"
        loading={isPending}
        onCancel={() => setOpen(false)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
