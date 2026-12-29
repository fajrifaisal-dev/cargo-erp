'use client';

import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ClipboardCheck,
  Plus,
  Search,
  Upload,
  Image as ImageIcon,
  X,
  Loader2,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { Shipment } from '@/types/database';
import {
  cancelShipmentReturn,
  recordShipmentReturn,
} from '@/app/actions/shipments';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { TablePagination } from '@/components/ui/TablePagination';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatDateIndo } from '@/lib/utils';

interface ReturnableOption {
  id: string;
  receipt_number: string;
  sender_name: string;
  receiver_name: string;
  destination_city: string;
  booking_date: string;
  shipment_status: string;
}

interface ReturnedShipmentsClientProps {
  returnedShipments: Shipment[];
  returnableShipments: ReturnableOption[];
}

/* Helper kompresi gambar otomatis di browser (max 1280px, JPEG 75%) agar foto bukti STT Kembali hemat storage VPS (~150-250 KB). */
async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.78)
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
      type: 'image/jpeg',
    });
  } catch {
    return file;
  }
}

/* Komponen UI Sub-Menu STT Kembali (/shipments/returned): daftar riwayat STT kembali, modal input + upload foto bukti terkompresi, lightbox preview, dan pagination. */
export function ReturnedShipmentsClient({
  returnedShipments,
  returnableShipments,
}: ReturnedShipmentsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal Tambah STT Kembali
  const [showModal, setShowModal] = useState(false);
  const [selectedSttId, setSelectedSttId] = useState('');
  const [returnDate, setReturnDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [returnNotes, setReturnNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Lightbox & Confirm Cancel
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Shipment | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const sttOptions = useMemo(
    () =>
      returnableShipments.map((s) => ({
        value: s.id,
        label: `${s.receipt_number} — ${s.sender_name}`,
        subLabel: `Tujuan: ${s.destination_city} • Penerima: ${s.receiver_name} (${s.shipment_status})`,
      })),
    [returnableShipments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return returnedShipments.filter((s) => {
      if (dateFrom && (s.stt_return_date || '') < dateFrom) return false;
      if (dateTo && (s.stt_return_date || '') > dateTo) return false;
      if (!q) return true;
      return (
        s.receipt_number.toLowerCase().includes(q) ||
        s.sender_name.toLowerCase().includes(q) ||
        s.receiver_name.toLowerCase().includes(q) ||
        s.destination_city.toLowerCase().includes(q) ||
        (s.stt_return_notes || '').toLowerCase().includes(q)
      );
    });
  }, [returnedShipments, search, dateFrom, dateTo]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const resetModal = () => {
    setSelectedSttId('');
    setReturnDate(new Date().toISOString().slice(0, 10));
    setReturnNotes('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran foto maksimal 5 MB.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(
      file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    );
  };

  /* Memanggil API POST /api/shipments/[id]/return-photo (jika ada foto) lalu Server Action recordShipmentReturn. */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedSttId) {
      setErrorMsg('Pilih nomor STT terlebih dahulu.');
      return;
    }
    if (!selectedFile) {
      setErrorMsg('Foto bukti STT Kembali wajib diunggah terlebih dahulu.');
      return;
    }

    startTransition(async () => {
      try {
        let uploadedPhotoUrl: string | null = null;

        if (selectedFile) {
          const compressed = await compressImageIfNeeded(selectedFile);
          const formData = new FormData();
          formData.append('file', compressed);

          const res = await fetch(
            `/api/shipments/${selectedSttId}/return-photo`,
            {
              method: 'POST',
              body: formData,
            }
          );
          const data = (await res.json()) as {
            ok?: boolean;
            photoUrl?: string;
            error?: string;
          };
          if (!res.ok || !data.photoUrl) {
            setErrorMsg(data.error || 'Gagal mengunggah foto bukti STT Kembali.');
            return;
          }
          uploadedPhotoUrl = data.photoUrl;
        }

        const res = await recordShipmentReturn({
          shipment_id: selectedSttId,
          stt_return_date: returnDate,
          stt_return_notes: returnNotes,
          stt_return_photo_url: uploadedPhotoUrl,
        });

        if (!res.ok) {
          setErrorMsg(res.error || 'Gagal mencatat STT Kembali.');
          return;
        }

        resetModal();
        setShowModal(false);
        setSuccessMsg('Dokumen STT Kembali berhasil dicatat.');
        router.refresh();
      } catch {
        setErrorMsg('Terjadi kesalahan saat menyimpan STT Kembali.');
      }
    });
  };

  /* Memanggil Server Action cancelShipmentReturn untuk membatalkan catatan STT Kembali jika salah input. */
  const executeCancel = () => {
    if (!cancelTarget) return;
    const id = cancelTarget.id;
    startTransition(async () => {
      const res = await cancelShipmentReturn(id);
      setCancelTarget(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal membatalkan status STT Kembali.');
        return;
      }
      setSuccessMsg('Catatan STT Kembali dibatalkan.');
      router.refresh();
    });
  };

  return (
    <div className="p-3.5 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-brand" />
            <h1 className="text-base font-extrabold text-gray-900">
              Daftar STT Kembali (Dokumen Resi Balik)
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Catat dan pantau pengembalian dokumen resi STT yang sudah ditandatangani penerima beserta foto bukti dan catatan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            resetModal();
            setShowModal(true);
          }}
          className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Catat STT Kembali</span>
        </button>
      </div>

      {errorMsg && !showModal && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          {successMsg}
        </div>
      )}

      {/* Full-Width Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-gray-900">
            Riwayat STT Kembali ({filtered.length} resi)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-slate-300 rounded-md"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 text-xs border border-slate-300 rounded-md"
            />
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari no. STT / pengirim / catatan..."
                className="h-8 pl-8 pr-2.5 text-xs border border-slate-300 rounded-md w-full sm:w-56"
              />
            </div>
          </div>
        </div>

        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[780px] text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-bold">No. STT</th>
                <th className="px-3 py-2 text-left font-bold">Pengirim / Penerima</th>
                <th className="px-3 py-2 text-left font-bold">Tujuan</th>
                <th className="px-3 py-2 text-left font-bold">Tgl STT Kembali</th>
                <th className="px-3 py-2 text-left font-bold">Catatan Kembali</th>
                <th className="px-3 py-2 text-left font-bold">Dicatat Oleh</th>
                <th className="px-3 py-2 text-center font-bold">Bukti Foto</th>
                <th className="px-3 py-2 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Belum ada dokumen STT Kembali tercatat. Klik &ldquo;Catat STT Kembali&rdquo; di kanan atas.
                  </td>
                </tr>
              ) : (
                paginated.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-bold text-indigo-700 whitespace-nowrap">
                      <Link href={`/shipments/${s.id}`} className="hover:underline">
                        {s.receipt_number}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-gray-900">{s.sender_name}</div>
                      <div className="text-[11px] text-slate-500">→ {s.receiver_name}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {s.destination_city}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap">
                      {s.stt_return_date ? formatDateIndo(s.stt_return_date) : '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-600 max-w-xs">
                      {s.stt_return_notes || '-'}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      <div className="font-semibold text-gray-800">
                        {s.stt_returned_by_name || 'Admin'}
                      </div>
                      {s.stt_returned_at && (
                        <div className="text-[10px] font-mono text-slate-400">
                          {new Intl.DateTimeFormat('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(s.stt_returned_at))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {s.stt_return_photo_url ? (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(s.stt_return_photo_url || null)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Lihat Foto</span>
                        </button>
                      ) : (
                        <span className="text-slate-400 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setCancelTarget(s)}
                        disabled={isPending}
                        title="Batalkan STT Kembali"
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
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

      {/* Modal Catat STT Kembali */}
      {showModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
                  <ClipboardCheck className="w-4 h-4 text-amber-400" />
                  <span>Catat Dokumen STT Kembali</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
                {errorMsg && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Pilih No. Resi / STT (Status Diterima / POD) *
                  </label>
                  {returnableShipments.length === 0 ? (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-relaxed">
                      Belum ada STT berstatus <strong>Diterima Cabang (POD)</strong> yang siap dicatat kembali. Ubah status STT menjadi <em>Diterima (POD)</em> terlebih dahulu di menu <strong>Resi Pengiriman (STT)</strong>.
                    </div>
                  ) : (
                    <SearchableSelect
                      options={sttOptions}
                      value={selectedSttId}
                      onChange={setSelectedSttId}
                      placeholder="-- Pilih No. STT (Diterima / POD) --"
                      searchPlaceholder="Cari nomor STT, pengirim, atau kota tujuan..."
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Tanggal STT Kembali *
                  </label>
                  <input
                    type="date"
                    required
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Catatan Kembali
                  </label>
                  <textarea
                    rows={2}
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder="Contoh: Diterima lengkap bertanda tangan & stempel toko tujuan"
                    className="w-full p-2.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Foto Bukti STT Kembali * (Wajib — Otomatis Dikompres)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-3 px-4 border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-lg text-slate-600 font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {selectedFile
                        ? `Terpilih: ${selectedFile.name}`
                        : 'Pilih Foto / Scan Dokumen STT (JPG/PNG/WEBP/PDF)'}
                    </span>
                  </button>
                  {previewUrl && (
                    <div className="mt-2 relative rounded-lg overflow-hidden border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Preview Bukti STT Kembali"
                        className="w-full max-h-48 object-contain bg-slate-50"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-9 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Simpan STT Kembali</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Lightbox Preview Foto */}
      {lightboxUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 z-[110] bg-slate-950/80 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-xl overflow-hidden max-w-2xl w-full shadow-2xl"
            >
              <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
                <span>Bukti Foto STT Kembali</span>
                <div className="flex items-center gap-2">
                  <a
                    href={lightboxUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-400 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Buka Tab Baru</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(null)}
                    className="p-1 hover:bg-slate-800 rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-3 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lightboxUrl}
                  alt="Bukti STT Kembali"
                  className="max-w-full max-h-[70vh] object-contain"
                />
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title={`Batalkan STT Kembali ${cancelTarget?.receipt_number || ''}?`}
        description="Data tanggal kembali, catatan, dan tautan foto akan dihapus dari daftar STT Kembali agar bisa diinput ulang jika diperlukan."
        confirmLabel="Ya, Batalkan"
        variant="danger"
        loading={isPending}
        onConfirm={executeCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
