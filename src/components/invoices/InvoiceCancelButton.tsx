'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ban } from 'lucide-react';
import { cancelInvoice } from '@/app/actions/invoices';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

interface InvoiceCancelButtonProps {
  invoiceId: string;
  invoiceNumber: string;
}

/* Tombol pembatalan (soft-cancel) Invoice berstatus Unpaid dengan ConfirmModal; seluruh STT di dalamnya otomatis dilepas agar bisa ditagihkan ulang. */
export function InvoiceCancelButton({
  invoiceId,
  invoiceNumber,
}: InvoiceCancelButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleConfirm = () => {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await cancelInvoice(invoiceId);
        setOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setOpen(false);
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal membatalkan invoice.'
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
        className="flex items-center gap-1.5 px-3 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors disabled:opacity-50"
      >
        <Ban className="w-3.5 h-3.5" />
        <span>Batalkan</span>
      </button>

      {errorMsg && (
        <span className="text-[11px] font-semibold text-rose-600">
          {errorMsg}
        </span>
      )}

      <ConfirmModal
        open={open}
        title="Batalkan Invoice Ini?"
        description={`Invoice ${invoiceNumber} akan ditandai sebagai Cancelled (Dibatalkan) dan seluruh resi STT di dalamnya akan otomatis dilepas agar bisa ditagihkan kembali pada invoice baru.`}
        confirmLabel="Ya, Batalkan Invoice"
        cancelLabel="Kembali"
        variant="danger"
        loading={isPending}
        onCancel={() => setOpen(false)}
        onConfirm={handleConfirm}
      />
    </>
  );
}
