'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Camera,
  Image as ImageIcon,
  MessageSquareText,
  Upload,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  X,
  ZoomIn,
  ArrowDownRight,
} from 'lucide-react';
import {
  AiQuotaInfo,
  AiScanSttResponse,
  ExtractedSttData,
} from '@/lib/ai/stt-schema';
import { compressImageForAiScan } from '@/lib/ai/image-compress';

export interface AiReviewFieldItem {
  key: string;
  label: string;
}

interface AiScanSttPanelProps {
  isProPlan: boolean;
  onApplyExtracted: (data: ExtractedSttData) => {
    filledCount: number;
    reviewFields: AiReviewFieldItem[];
    matchedMemberName?: string;
  };
  onFocusField?: (fieldKey: string) => void;
}

const SCAN_STEPS = [
  'Mengompres & menyiapkan dokumen...',
  'AI memindai tulisan tangan & struktur nota...',
  'Mencocokkan Member & Wilayah Indonesia...',
] as const;

export function AiScanSttPanel({
  isProPlan,
  onApplyExtracted,
  onFocusField,
}: AiScanSttPanelProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'image' | 'text'>('image');
  const [waText, setWaText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showLightbox, setShowLightbox] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quota, setQuota] = useState<AiQuotaInfo | null>(null);
  const [configured, setConfigured] = useState(true);
  const [lastResult, setLastResult] = useState<{
    filledCount: number;
    reviewFields: AiReviewFieldItem[];
    notes: string[];
    matchedMemberName?: string;
  } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  void isProPlan; // Selama masa Beta Testing, terbuka untuk semua paket dengan kuota harian

  // Muat info kuota harian saat panel dibuka
  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/ai/scan-stt')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        if (json.quota) setQuota(json.quota);
        if (typeof json.configured === 'boolean') setConfigured(json.configured);
      })
      .catch(() => {
        // Ignore transient status fetch error
      });
    return () => {
      active = false;
    };
  }, [open]);

  // Cleanup object URL preview
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = useCallback((file: File | null) => {
    setErrorMsg(null);
    setLastResult(null);
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setSelectedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }, []);

  // Support Ctrl+V paste gambar saat panel terbuka di tab image
  useEffect(() => {
    if (!open || tab !== 'image') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            e.preventDefault();
            handleSelectFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, tab, handleSelectFile]);

  // Animasi perpindahan tahap progress selama scanning berlangsung
  useEffect(() => {
    if (!isScanning) {
      setScanStepIndex(0);
      return;
    }
    const t1 = window.setTimeout(() => setScanStepIndex(1), 650);
    const t2 = window.setTimeout(() => setScanStepIndex(2), 2100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isScanning]);

  const runScan = async () => {
    setErrorMsg(null);
    setLastResult(null);

    if (tab === 'image' && !selectedFile) {
      setErrorMsg('Ambil foto, pilih dari galeri, atau paste (Ctrl+V) surat jalan terlebih dahulu.');
      return;
    }
    if (tab === 'text' && waText.trim().length < 5) {
      setErrorMsg('Tempel pesan WhatsApp orderan customer terlebih dahulu.');
      return;
    }

    setIsScanning(true);
    setScanStepIndex(0);
    try {
      let res: Response;
      if (tab === 'image' && selectedFile) {
        const compressed = await compressImageForAiScan(selectedFile);
        const fd = new FormData();
        fd.append('file', compressed);
        res = await fetch('/api/ai/scan-stt', {
          method: 'POST',
          body: fd,
        });
      } else {
        res = await fetch('/api/ai/scan-stt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: waText.trim() }),
        });
      }

      const json = (await res.json()) as Partial<AiScanSttResponse> & {
        error?: string;
      };

      if (json.quota) setQuota(json.quota);

      if (!res.ok || !json.data) {
        setErrorMsg(json.error || 'Gagal memproses data dengan AI.');
        return;
      }

      const applied = onApplyExtracted(json.data);
      setLastResult({
        filledCount: applied.filledCount,
        reviewFields: applied.reviewFields,
        notes: json.data.notes_for_admin || [],
        matchedMemberName: applied.matchedMemberName,
      });
    } catch {
      setErrorMsg('Koneksi terputus saat menghubungi layanan AI. Coba lagi.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <>
      <style>{`
        @keyframes aiLaserSweep {
          0% { top: 4%; opacity: 0.9; }
          50% { top: 92%; opacity: 1; }
          100% { top: 4%; opacity: 0.9; }
        }
        .ai-laser-bar {
          animation: aiLaserSweep 1.8s ease-in-out infinite;
        }
      `}</style>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header Bar */}
        <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs text-slate-900">
                  Create with AI
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  BETA
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Upload foto surat jalan / nota atau paste chat WhatsApp untuk mengisi form otomatis.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {quota && (
              <span className="text-[11px] font-mono font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
                Sisa {quota.remaining}/{quota.limit} hari ini
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="h-9 sm:h-8 px-3.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>{open ? 'Tutup Panel AI' : 'Scan Foto / Paste WA'}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Body */}
        {open && (
          <div className="p-3.5 sm:p-4 space-y-3">
            {!configured && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">GEMINI_API_KEY belum terpasang.</span>{' '}
                  Tambahkan <code className="font-mono bg-amber-100 px-1 rounded">GEMINI_API_KEY</code> di file <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> lalu restart server.
                </div>
              </div>
            )}

            {/* Mode Tabs (Full-width 50/50 di mobile, ringkas pas konten di desktop) */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-fit">
              <button
                type="button"
                onClick={() => {
                  setTab('image');
                  setErrorMsg(null);
                }}
                className={`flex-1 sm:flex-initial px-3.5 h-9 sm:h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  tab === 'image'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan Foto / Nota</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('text');
                  setErrorMsg(null);
                }}
                className={`flex-1 sm:flex-initial px-3.5 h-9 sm:h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  tab === 'text'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>Paste Chat WA</span>
              </button>
            </div>

            {tab === 'image' ? (
              <div className="space-y-3">
                {/* Input terpisah: Kamera langsung vs Galeri (penting di HP Android/iOS) */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectFile(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectFile(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />

                {!previewUrl ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleSelectFile(e.dataTransfer.files?.[0] || null);
                    }}
                    className="border-2 border-dashed border-slate-300 rounded-2xl p-4 sm:p-5 text-center bg-slate-50/70 space-y-3"
                  >
                    <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                    <div>
                      <div className="text-xs font-bold text-slate-700">
                        Foto langsung surat jalan atau pilih dari galeri / WhatsApp
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Mendukung tulisan tangan, foto miring, ketikan, &amp; screenshot WA (bisa juga Ctrl+V di desktop).
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-md mx-auto">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="h-11 sm:h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors"
                      >
                        <Camera className="w-4 h-4 text-amber-300" />
                        <span>Ambil Foto Kamera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="h-11 sm:h-9 px-3 rounded-xl bg-white text-slate-800 border border-slate-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-100 transition-colors"
                      >
                        <ImageIcon className="w-4 h-4 text-slate-600" />
                        <span>Pilih dari Galeri</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                    {/* Preview Frame dengan Laser Scanner Overlay saat isScanning */}
                    <div className="relative w-full max-w-sm mx-auto aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 border border-slate-300">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Preview surat jalan"
                        className={`w-full h-full object-contain transition-all duration-300 ${
                          isScanning ? 'opacity-75 scale-[1.01]' : 'opacity-100'
                        }`}
                      />

                      {/* Scanner Overlay saat AI sedang memindai */}
                      {isScanning && (
                        <div className="absolute inset-0 pointer-events-none">
                          {/* 4 Sudut Frame Bidik Scanner */}
                          <div className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-amber-400 rounded-tl" />
                          <div className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-amber-400 rounded-tr" />
                          <div className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-amber-400 rounded-bl" />
                          <div className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-amber-400 rounded-br" />

                          {/* Garis Laser Sweep Naik-Turun */}
                          <div className="ai-laser-bar absolute left-2 right-2 h-0.5 bg-amber-400 shadow-[0_0_12px_3px_rgba(251,191,36,0.85)]" />

                          {/* Badge status mengambang di bawah preview */}
                          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 bg-slate-950/85 text-amber-300 text-[11px] font-semibold px-3 py-1 rounded-full flex items-center gap-1.5 whitespace-nowrap">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Memindai dokumen...</span>
                          </div>
                        </div>
                      )}

                      {/* Tombol Zoom saat tidak scanning */}
                      {!isScanning && (
                        <button
                          type="button"
                          onClick={() => setShowLightbox(true)}
                          className="absolute bottom-2 right-2 bg-slate-950/80 hover:bg-slate-900 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Lihat Foto Asli</span>
                        </button>
                      )}
                    </div>

                    {/* Live Progress Steps saat scanning */}
                    {isScanning ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                        {SCAN_STEPS.map((label, idx) => {
                          const done = idx < scanStepIndex;
                          const active = idx === scanStepIndex;
                          return (
                            <div
                              key={label}
                              className={`flex items-center gap-2 text-[11px] transition-colors ${
                                active
                                  ? 'text-slate-900 font-bold'
                                  : done
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-slate-400'
                              }`}
                            >
                              {done ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                              ) : active ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600 flex-shrink-0" />
                              ) : (
                                <span className="w-3.5 h-3.5 rounded-full border border-slate-300 flex-shrink-0" />
                              )}
                              <span>{label}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="text-slate-600 truncate max-w-[200px] sm:max-w-xs font-mono">
                          {selectedFile?.name}{' '}
                          {selectedFile ? `(${(selectedFile.size / 1024).toFixed(0)} KB)` : ''}
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="font-semibold text-slate-700 underline hover:text-slate-900"
                          >
                            Foto Ulang
                          </button>
                          <button
                            type="button"
                            onClick={() => galleryInputRef.current?.click()}
                            className="font-semibold text-slate-700 underline hover:text-slate-900"
                          >
                            Ganti Galeri
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectFile(null)}
                            className="font-semibold text-red-600 hover:text-red-700 flex items-center gap-0.5"
                          >
                            <X className="w-3.5 h-3.5" /> Hapus
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <textarea
                  rows={4}
                  value={waText}
                  onChange={(e) => setWaText(e.target.value)}
                  placeholder={
                    'Tempel chat WA orderan customer di sini...\nContoh: "Mas kirim 14 dus sparepart berat 139 kg dari Makassar ke Surabaya a/n Sanix AC, pengirim Mitra Pori, bayar tagihan/invoice"'
                  }
                  className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-500"
                />
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {lastResult && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>
                      Berhasil mengisi {lastResult.filledCount} kolom STT otomatis!
                      {lastResult.matchedMemberName
                        ? ` (Member: ${lastResult.matchedMemberName})`
                        : ''}
                    </span>
                  </div>
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => setShowLightbox(true)}
                      className="text-[11px] font-bold text-emerald-800 underline flex items-center gap-1"
                    >
                      <ZoomIn className="w-3.5 h-3.5" /> Bandingkan Foto
                    </button>
                  )}
                </div>

                {lastResult.reviewFields.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-amber-900">
                      Mohon cek ulang (ketuk untuk lompat ke kolom bertanda kuning):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {lastResult.reviewFields.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onFocusField?.(item.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold transition-colors"
                        >
                          <span>{item.label}</span>
                          <ArrowDownRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {lastResult.notes.length > 0 && (
                  <ul className="list-disc pl-4 text-[11px] text-emerald-800 space-y-0.5">
                    {lastResult.notes.map((n, idx) => (
                      <li key={idx}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2 border-t border-slate-100">
              <span className="text-[11px] text-slate-500 text-center sm:text-left leading-relaxed">
                AI hanya mengisi draft form — admin tetap memeriksa sebelum klik Simpan STT.
              </span>
              <button
                type="button"
                disabled={isScanning || !configured}
                onClick={runScan}
                className="self-stretch sm:self-auto h-10 sm:h-9 px-5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Sedang Memindai...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Ekstrak &amp; Isi Form</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Full-Screen Lightbox Preview Foto Asli (Mobile-Friendly) */}
      {showLightbox && previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col p-3 sm:p-6"
          onClick={() => setShowLightbox(false)}
        >
          <div className="flex items-center justify-between text-white pb-3">
            <span className="text-xs font-bold truncate">
              Foto Surat Jalan Asli — {selectedFile?.name}
            </span>
            <button
              type="button"
              onClick={() => setShowLightbox(false)}
              className="h-10 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <X className="w-4 h-4" /> Tutup
            </button>
          </div>
          <div
            className="flex-1 flex items-center justify-center overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Foto surat jalan penuh"
              className="max-w-full max-h-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
}
