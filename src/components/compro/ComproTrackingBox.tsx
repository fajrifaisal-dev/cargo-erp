'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Search,
  Ship,
  X,
} from 'lucide-react';
import { DST_ROUTES, buildMarketingWaUrl } from '@/lib/compro-data';
import {
  getPublicShipmentTracking,
  type PublicTrackingData,
} from '@/app/actions/tracking';

const CARGO_TYPES = [
  'Cargo Retail / Umum (per Kg)',
  'Barang Volume / Kubikasi (CBM)',
  'Borongan / Proyek / Pindahan',
  'Kontainer FCL / LCL',
  'Kendaraan (Mobil / Motor) & Alat Berat',
] as const;

interface TimelineStep {
  date: string;
  title: string;
  description: string;
}

function buildModalTimeline(data: PublicTrackingData): TimelineStep[] {
  const rank: Record<PublicTrackingData['shipment_status'], number> = {
    Pending: 0,
    'Muat Kapal': 1,
    'Tiba Pelabuhan': 2,
    'Diterima Cabang': 3,
  };
  const currentRank = rank[data.shipment_status] ?? 0;

  const steps: TimelineStep[] = [
    {
      date: data.booking_date?.slice(0, 10) || '-',
      title: 'Pesanan Dibuat',
      description: `Resi ${data.receipt_number} tercatat di gudang asal (${data.origin_city})`,
    },
  ];

  if (data.pickup_date || currentRank >= 0) {
    steps.push({
      date: (data.pickup_date || data.booking_date)?.slice(0, 10) || '-',
      title: 'Pengiriman Diproses',
      description:
        currentRank === 0
          ? 'Sedang diproses / menunggu jadwal muat kapal'
          : `Diproses dari ${data.origin_city} (${data.service_type} • ${data.transport_via})`,
    });
  }

  if (currentRank >= 1) {
    steps.push({
      date:
        data.departure_date?.slice(0, 10) ||
        data.booking_date?.slice(0, 10) ||
        '-',
      title: 'Muat Kapal / Dalam Perjalanan',
      description: data.vessel_name
        ? `Armada / Kapal: ${data.vessel_name} menuju ${data.destination_city}`
        : `Dalam perjalanan menuju ${data.destination_city}`,
    });
  }

  if (currentRank >= 2) {
    steps.push({
      date:
        data.received_date?.slice(0, 10) ||
        data.departure_date?.slice(0, 10) ||
        '-',
      title: 'Tiba di Pelabuhan / Cabang Tujuan',
      description: `Muatan tiba di ${data.destination_city}${
        data.delivery_province ? `, ${data.delivery_province}` : ''
      }`,
    });
  }

  if (currentRank >= 3) {
    steps.push({
      date: data.received_date?.slice(0, 10) || '-',
      title: 'Barang Telah Diterima (POD)',
      description: data.receiver_person
        ? `Diterima oleh: ${data.receiver_person}`
        : 'Telah diterima di tujuan',
    });
  }

  return steps.reverse();
}

export function ComproTrackingBox() {
  const [activeTab, setActiveTab] = useState<'track' | 'tariff'>('track');
  const [receipt, setReceipt] = useState('');
  const [selectedDest, setSelectedDest] = useState(DST_ROUTES[0].destination);
  const [selectedType, setSelectedType] = useState<string>(CARGO_TYPES[0]);
  const [cargoNote, setCargoNote] = useState('');

  // Modal state for inline tracking lookup
  const [isSearching, setIsSearching] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [searchedCode, setSearchedCode] = useState('');
  const [trackingResult, setTrackingResult] =
    useState<PublicTrackingData | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen]);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = receipt.trim();
    if (!clean || isSearching) return;

    setIsSearching(true);
    setSearchError(null);
    setSearchedCode(clean);

    try {
      const data = await getPublicShipmentTracking(clean);
      setTrackingResult(data);
      setModalOpen(true);
    } catch {
      setTrackingResult(null);
      setSearchError(
        'Gagal memuat data pelacakan. Silakan coba beberapa saat lagi.'
      );
      setModalOpen(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleTariffWa = (e: React.FormEvent) => {
    e.preventDefault();
    const extra = cargoNote.trim()
      ? ` Detail barang/berat: ${cargoNote.trim()}.`
      : '';
    const url = buildMarketingWaUrl(
      `Halo PT. DST, saya mau tanya estimasi tarif pengiriman dari Surabaya ke ${selectedDest} untuk layanan "${selectedType}".${extra}`
    );
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const timeline = trackingResult ? buildModalTimeline(trackingResult) : [];

  return (
    <>
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xl shadow-blue-950/10 overflow-hidden">
        {/* Thin 3-Color Brand Bar Matching Official PT. DST Logo (Navy • Red • Gold) */}
        <div className="h-1 w-full bg-gradient-to-r from-[#0B2C6F] via-[#DC2626] to-[#EAB308]" />

        {/* Top Segmented Tab Bar */}
        <div className="px-4 sm:px-7 pt-4 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/60">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 h-9 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200 ${
                activeTab === 'track'
                  ? 'bg-[#0B2C6F] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0B2C6F]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Lacak Resi</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tariff')}
              className={`inline-flex items-center gap-2 px-4 sm:px-5 h-9 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200 ${
                activeTab === 'tariff'
                  ? 'bg-[#DC2626] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#DC2626]'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Tanya Tarif</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Tracking Real-Time &amp; Respon Cepat Marketing</span>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-5 sm:p-7">
          {activeTab === 'track' ? (
            <div
              key="panel-track"
              className="space-y-3 animate-in fade-in duration-200"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0B2C6F]">
                  Cek Status Pengiriman Barang (Nomor Resi)
                </h2>
                <span className="text-[11px] font-medium text-slate-400">
                  Format: DST-00001-14-12-2026
                </span>
              </div>

              <form
                onSubmit={handleTrack}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={receipt}
                    onChange={(e) => setReceipt(e.target.value)}
                    placeholder="Masukkan nomor resi pengiriman Anda..."
                    required
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white focus:border-[#0B2C6F] focus:ring-2 focus:ring-[#0B2C6F]/15 focus:outline-none text-sm font-mono font-semibold text-slate-900 transition-all"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className="h-12 px-7 rounded-xl bg-[#0B2C6F] hover:bg-[#082052] disabled:opacity-70 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all hover:shadow-md flex-shrink-0"
                >
                  {isSearching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Melacak...</span>
                    </>
                  ) : (
                    <>
                      <span>Lacak Sekarang</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : (
            <div
              key="panel-tariff"
              className="space-y-3 animate-in fade-in duration-200"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0B2C6F]">
                  Konsultasi Estimasi Ongkir via WhatsApp Marketing
                </h2>
                <span className="text-[11px] font-medium text-slate-400">
                  Langsung terhubung ke staf resmi PT. DST
                </span>
              </div>

              <form
                onSubmit={handleTariffWa}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
              >
                <div className="sm:col-span-4 relative">
                  <MapPin className="w-4 h-4 text-[#DC2626] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedDest}
                    onChange={(e) => setSelectedDest(e.target.value)}
                    aria-label="Pilih kota tujuan"
                    className="w-full h-12 pl-9 pr-3 rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-sm font-semibold text-slate-800 focus:border-[#0B2C6F] focus:outline-none transition-colors"
                  >
                    {DST_ROUTES.map((r) => (
                      <option key={r.slug} value={r.destination}>
                        Surabaya → {r.destination}
                      </option>
                    ))}
                    <option value="Kota Lain di Kalimantan / Sulawesi">
                      Kota Lainnya...
                    </option>
                  </select>
                </div>

                <div className="sm:col-span-3 relative">
                  <Package className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    aria-label="Pilih jenis layanan"
                    className="w-full h-12 pl-9 pr-3 rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-sm font-semibold text-slate-800 focus:border-[#0B2C6F] focus:outline-none transition-colors"
                  >
                    {CARGO_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={cargoNote}
                    onChange={(e) => setCargoNote(e.target.value)}
                    placeholder="Berat / Barang (ops.)"
                    aria-label="Estimasi berat atau jenis barang"
                    className="w-full h-12 px-3 rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-xs sm:text-sm font-medium text-slate-800 focus:border-[#0B2C6F] focus:outline-none transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  className="sm:col-span-3 h-12 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 shadow-sm transition-all hover:shadow-md"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Tanya via WA</span>
                </button>
              </form>
            </div>
          )}

          {/* Bottom Trust Micro-Row */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-center sm:justify-between gap-x-5 gap-y-1.5 text-[11px] sm:text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
              <span>
                <strong className="text-slate-700">Min. 50 Kg</strong> / Kubikasi (CBM) / Borongan
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
              <span>
                <strong className="text-slate-700">Door to Door</strong> &amp; Port to Door
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
              <span>
                <strong className="text-slate-700">Cabang:</strong> Surabaya, Makassar, Banjarmasin
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Inline Tracking Result Modal Popup (Rendered via Portal so it always sits above sticky Navbar & Floating WA) */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hasil Pelacakan Resi Pengiriman"
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="w-full max-w-xl max-h-[86vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Top 3-Color Brand Bar */}
            <div className="h-1 w-full bg-gradient-to-r from-[#0B2C6F] via-[#DC2626] to-[#EAB308]" />

            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/compro/logo-dst.jpg"
                  alt="PT. Duta Sarana Transportasi"
                  className="w-9 h-9 rounded-full object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-500">
                    Hasil Pelacakan Resi
                  </div>
                  <div className="text-sm sm:text-base font-extrabold font-mono text-[#0B2C6F] truncate">
                    {searchedCode}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup modal pelacakan"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
              {searchError ? (
                <div className="py-6 text-center space-y-2">
                  <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
                  <div className="text-base font-extrabold text-slate-900">
                    Terjadi Gangguan Koneksi
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {searchError}
                  </p>
                </div>
              ) : !trackingResult ? (
                <div className="py-6 text-center space-y-3">
                  <AlertCircle className="w-11 h-11 text-[#DC2626] mx-auto" />
                  <div className="text-base sm:text-lg font-extrabold text-slate-900">
                    Resi &ldquo;{searchedCode}&rdquo; Tidak Ditemukan
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Pastikan nomor resi yang Anda masukkan sudah benar sesuai bukti pengiriman, atau hubungi tim marketing kami untuk bantuan pengecekan.
                  </p>
                  <div className="pt-2">
                    <a
                      href={buildMarketingWaUrl(
                        `Halo PT. DST, saya mau minta bantuan pengecekan status pengiriman dengan nomor resi: ${searchedCode}`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs sm:text-sm transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Tanya Status via WhatsApp</span>
                    </a>
                  </div>
                </div>
              ) : (
                <>
                  {/* Status Banner & Key Info */}
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/90 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B2C6F] text-white text-xs font-bold">
                        <Ship className="w-3.5 h-3.5 text-[#FBBF24]" />
                        <span>{trackingResult.shipment_status}</span>
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {trackingResult.service_type} •{' '}
                        {trackingResult.transport_via}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 text-xs">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400">
                          Rute Pengiriman
                        </div>
                        <div className="font-extrabold text-[#0B2C6F] mt-0.5">
                          {trackingResult.origin_city} →{' '}
                          {trackingResult.destination_city}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-400">
                          Muatan / Koli
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">
                          {trackingResult.total_koli} Koli •{' '}
                          {trackingResult.total_weight_kg} Kg
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <div className="text-[11px] font-semibold text-slate-400">
                          Nama Barang
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5 truncate">
                          {trackingResult.goods_description || '-'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Vertical Status Timeline */}
                  <div className="space-y-3">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Riwayat Perjalanan Kargo
                    </div>
                    <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                      {timeline.map((step, idx) => (
                        <div key={`${step.title}-${idx}`} className="relative">
                          <span
                            className={`absolute -left-5 top-1 w-3.5 h-3.5 rounded-full ring-4 ring-white ${
                              idx === 0 ? 'bg-[#DC2626]' : 'bg-[#0B2C6F]'
                            }`}
                          />
                          <div className="text-[11px] font-mono font-semibold text-slate-400">
                            {step.date}
                          </div>
                          <div className="text-sm font-extrabold text-[#0B2C6F]">
                            {step.title}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {step.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
              <Link
                href={`/track/${encodeURIComponent(searchedCode)}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B2C6F] hover:text-[#DC2626] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka halaman penuh</span>
              </Link>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 h-9 rounded-xl bg-[#0B2C6F] hover:bg-[#082052] text-white font-bold text-xs transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
          </div>,
          document.body
        )}
    </>
  );
}
