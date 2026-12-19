'use client';

import React, { useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { updateShipmentStatus } from '@/app/actions/shipments';
import { Shipment } from '@/types/database';
import {
  RefreshCw,
  CheckCircle2,
  Truck,
  Ship,
  PackageCheck,
  Upload,
  Loader2,
  ExternalLink,
} from 'lucide-react';

type ShipmentStatus = Shipment['shipment_status'];

interface ShipmentStatusModalProps {
  shipmentId: string;
  currentStatus: ShipmentStatus;
  receivedDate: string | null;
  receiverPerson: string | null;
  podPhotoUrl: string | null;
}

export function ShipmentStatusModal({
  shipmentId,
  currentStatus,
  receivedDate,
  receiverPerson,
  podPhotoUrl,
}: ShipmentStatusModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<ShipmentStatus>(currentStatus);
  const [receiver, setReceiver] = useState(receiverPerson || '');
  const [date, setDate] = useState(
    receivedDate || new Date().toISOString().slice(0, 10)
  );
  const [photoUrl, setPhotoUrl] = useState(podPhotoUrl || '');
  const [uploadingPod, setUploadingPod] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const podFileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePodPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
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
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah foto bukti POD.'
      );
    } finally {
      setUploadingPod(false);
      if (podFileInputRef.current) podFileInputRef.current.value = '';
    }
  };

  const handleUpdate = () => {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        await updateShipmentStatus(
          shipmentId,
          status,
          status === 'Diterima Cabang'
            ? {
                received_date: date,
                receiver_person: receiver,
                pod_photo_url: photoUrl || undefined,
              }
            : undefined
        );
        setIsOpen(false);
        router.refresh();
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memperbarui status STT.'
        );
      }
    });
  };

  return (
    <>
      <button
        onClick={() => {
          setErrorMsg(null);
          setIsOpen(true);
        }}
        className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white hover:bg-slate-50 text-gray-900 border border-slate-200 text-xs font-bold transition-colors"
      >
        <RefreshCw className="w-3.5 h-3.5 text-brand" />
        <span>Update Status</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
            <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-brand" />
                  Update Status Siklus Operasional
                </h3>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-slate-400 hover:text-gray-900 text-xs font-bold"
                >
                  ✕
                </button>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">
                    Status Pengiriman Saat Ini
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { val: 'Pending', label: 'Pending Gudang', icon: Truck },
                        { val: 'Muat Kapal', label: 'Muat Kapal', icon: Ship },
                        {
                          val: 'Tiba Pelabuhan',
                          label: 'Tiba Pelabuhan',
                          icon: CheckCircle2,
                        },
                        {
                          val: 'Diterima Cabang',
                          label: 'Diterima (POD)',
                          icon: PackageCheck,
                        },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.val}
                        type="button"
                        onClick={() => setStatus(s.val)}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-colors ${
                          status === s.val
                            ? 'bg-brand-soft border-brand-soft text-brand font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <s.icon className="w-3.5 h-3.5" />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {status === 'Diterima Cabang' && (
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
                  onClick={() => setIsOpen(false)}
                  className="px-4 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-800 font-semibold text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleUpdate}
                  disabled={isPending || uploadingPod}
                  className="px-4 h-9 rounded-xl bg-brand font-bold text-xs disabled:opacity-50"
                >
                  {isPending ? 'Menyimpan...' : 'Perbarui Status'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
