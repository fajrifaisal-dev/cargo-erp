'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Radar,
  Headphones,
  Ship,
  MapPin,
} from 'lucide-react';

const SLIDES = [
  {
    id: 'slide-1',
    eyebrow: 'PT. DUTA SARANA TRANSPORTASI',
    titleLine1: 'JASA KIRIM CARGO',
    titleLine2: 'TERPERCAYA',
    desc: 'Mitra ekspedisi laut & darat dari Surabaya menuju Kalimantan dan Sulawesi via Kapal Cepat Ro-Ro & Kontainer dengan 3 cabang resmi.',
    image: '/images/compro/hero-cargo.jpg',
    imageAlt:
      'Armada Truk Hino PT. Duta Sarana Transportasi dan Kapal Ro-Ro di Pelabuhan',
    imagePos: 'object-[48%_62%]',
    caption: 'Armada Kapal Cepat Ro-Ro • Surabaya – Kalimantan – Sulawesi',
    highlights: [
      { icon: DoorOpen, label: 'Door to Door Service' },
      { icon: Radar, label: 'Tracking Real-Time' },
      { icon: Headphones, label: 'Konsultasi Mudah' },
    ],
  },
  {
    id: 'slide-2',
    eyebrow: 'KAPAL CEPAT RO-RO & KONTAINER',
    titleLine1: 'KIRIM BARANG',
    titleLine2: 'TANPA KENDALA',
    desc: 'Melayani kargo retail min. 50 Kg, kubikasi (CBM), borongan proyek, hingga pengiriman mobil, motor, dan alat berat antar pulau.',
    image: '/images/compro/service-roro.jpg',
    imageAlt: 'Truk PT. Duta Sarana Transportasi Muat ke Kapal Cepat Ro-Ro',
    imagePos: 'object-center',
    caption: 'Jadwal Keberangkatan Rutin • Pengawasan Tim Operasional Resmi',
    highlights: [
      { icon: Ship, label: 'Jadwal Kapal Rutin' },
      { icon: Radar, label: 'Tracking Resi Online' },
      { icon: Headphones, label: '3 Cabang Resmi' },
    ],
  },
] as const;

export function ComproHeroSlider() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActive((prev) => (prev + 1) % SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = SLIDES[active];

  return (
    <section
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full lg:min-h-[490px] flex items-center overflow-hidden bg-gradient-to-br from-white via-[#F8FAFC] to-[#EBF3FC] border-b border-slate-200/80"
    >
      {/* Subtle Clean Architectural Dot Pattern on Left Canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: 'radial-gradient(#94A3B8 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      />

      {/* Desktop Right-Side Diagonal Accent Bar (PT. DST Red → Gold → Navy) */}
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none absolute inset-y-0 right-0 w-[56.8%] bg-gradient-to-b from-[#DC2626] via-[#EAB308] to-[#0B2C6F]"
        style={{
          clipPath: 'polygon(9.2% 0%, 100% 0%, 100% 100%, 0% 100%)',
        }}
      />

      {/* Desktop Right-Side Full-Color Sharp Photo with Smooth Cross-Fade + Subtle Ken Burns Zoom */}
      <div
        className="hidden lg:block absolute inset-y-0 right-0 w-[56%] overflow-hidden bg-slate-900"
        style={{
          clipPath: 'polygon(9.2% 0%, 100% 0%, 100% 100%, 0% 100%)',
        }}
      >
        {SLIDES.map((s, idx) => {
          const isActive = idx === active;
          return (
            <div
              key={s.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.image}
                alt={s.imageAlt}
                fetchPriority={idx === 0 ? 'high' : 'low'}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding="async"
                className={`w-full h-full object-cover ${s.imagePos} transition-transform duration-[6500ms] ease-out ${
                  isActive ? 'scale-[1.04]' : 'scale-100'
                }`}
              />
            </div>
          );
        })}

        {/* Subtle top-right caption pill (clear of truck bumper & overlapping tracking widget) */}
        <div className="absolute top-5 right-6 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B2C6F]/90 backdrop-blur-sm text-white text-xs font-semibold shadow-md border border-white/15 transition-all duration-500">
          <MapPin className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
          <span>{slide.caption}</span>
        </div>
      </div>

      {/* Edge Slider Arrows */}
      <button
        type="button"
        aria-label="Slide sebelumnya"
        onClick={() =>
          setActive((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)
        }
        className="hidden md:flex absolute left-3 lg:left-5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#0B2C6F] border border-slate-200 shadow-sm items-center justify-center transition-all hover:scale-105"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        aria-label="Slide berikutnya"
        onClick={() => setActive((prev) => (prev + 1) % SLIDES.length)}
        className="hidden md:flex absolute right-3 lg:right-5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#0B2C6F] border border-slate-200 shadow-sm items-center justify-center transition-all hover:scale-105"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Main Content Container */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-14 pt-8 pb-16 lg:pt-10 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-0 items-center">
          {/* Left Column: Crisp Typography with Smooth Slide Transition */}
          <div className="lg:col-span-6 lg:pr-10">
            <div
              key={slide.id}
              className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500"
            >
              <h1 className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold tracking-tight leading-[1.2] text-[#0B2C6F]">
                {slide.titleLine1}
                <br />
                <span className="text-[#DC2626] inline-block mt-1">
                  {slide.titleLine2}
                </span>
              </h1>

              <p className="text-sm sm:text-[15px] text-slate-600 font-medium leading-relaxed max-w-md">
                {slide.desc}
              </p>

              {/* 3 Feature Strip (PT. DST Navy + Gold Icons) */}
              <div className="grid grid-cols-3 divide-x divide-white/20 rounded-xl bg-[#0B2C6F] text-white shadow-lg shadow-blue-950/15 overflow-hidden max-w-md">
                {slide.highlights.map((h) => (
                  <div
                    key={h.label}
                    className="px-2.5 py-3 flex flex-col items-center text-center gap-1.5"
                  >
                    <h.icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#FBBF24]" />
                    <span className="text-[11px] font-semibold leading-tight">
                      {h.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Slide Indicator Dots */}
            <div className="flex items-center gap-2 pt-5">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setActive(idx)}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    idx === active
                      ? 'w-8 bg-[#DC2626]'
                      : 'w-2.5 bg-slate-300 hover:bg-[#0B2C6F]/60'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Mobile / Tablet Stacked Crisp Photo with Cross-Fade */}
          <div className="lg:hidden relative rounded-2xl overflow-hidden border border-slate-200 shadow-lg aspect-[16/10] bg-slate-900">
            {SLIDES.map((s, idx) => {
              const isActive = idx === active;
              return (
                <img
                  key={`${s.id}-mobile`}
                  src={s.image}
                  alt={s.imageAlt}
                  fetchPriority={idx === 0 ? 'high' : 'low'}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className={`absolute inset-0 w-full h-full object-cover ${s.imagePos} transition-opacity duration-700 ${
                    isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
              );
            })}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/65 to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 inline-flex items-center gap-1.5 text-white text-[11px] font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
              <span className="truncate">{slide.caption}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
