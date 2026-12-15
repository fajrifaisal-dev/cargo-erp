'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, X, Phone, Mail, MapPin, MessageCircle } from 'lucide-react';
import {
  DST_BRANCHES,
  DST_ROUTES,
  DST_SITE,
  buildMarketingWaUrl,
} from '@/lib/compro-data';

interface ComproShellProps {
  children: React.ReactNode;
  logoUrl?: string | null;
  basePath?: '/compro' | '';
}

export function ComproShell({
  children,
  logoUrl,
  basePath = '/compro',
}: ComproShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);

  const resolvedLogo = logoUrl || DST_SITE.logoFallback;
  const homeHref = basePath || '/';
  const blogHref = `${basePath}/blog`;
  const waHref = buildMarketingWaUrl();

  const navItems = [
    { label: 'Beranda', href: homeHref },
    { label: 'Tentang Kami', href: `${basePath}/tentang-kami` },
    { label: 'Layanan', href: `${basePath}/layanan` },
    { label: 'Rute Pengiriman', href: `${homeHref}#rute` },
    { label: 'Artikel', href: blogHref },
    { label: 'Lacak Resi', href: '/track' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 antialiased">
      {/* Clean Sticky White Navbar (Inspired by JLogistik & UExpress) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <Link href={homeHref} className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedLogo}
              alt={DST_SITE.brandName}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-contain border border-slate-200 bg-white p-0.5 flex-shrink-0"
            />
            <div className="leading-tight min-w-0">
              <div className="text-sm sm:text-base font-extrabold text-[#0B2C6F] tracking-tight truncate">
                PT. Duta Sarana Transportasi
              </div>
              <div className="text-[11px] font-medium text-slate-500 hidden sm:block">
                Ekspedisi Kapal Ferry &amp; Kontainer
              </div>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-700">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="hover:text-[#0B2C6F] transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Desktop Gold/Orange WhatsApp Pill CTA (Like JLogistik) */}
          <div className="hidden lg:flex items-center">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 h-10 rounded-full bg-[#C59638] hover:bg-[#AD812B] text-white text-sm font-bold shadow-xs transition-colors"
            >
              <span>WhatsApp</span>
            </a>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            aria-label="Buka menu navigasi"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 shadow-lg">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                {item.label}
              </Link>
            ))}
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Marketing ({DST_SITE.marketingWaDisplay})</span>
            </a>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Corporate Navy Footer — 3 Cabang Resmi (Tanpa Link Login ERP) */}
      <footer className="bg-[#0B2C6F] text-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-white/15">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolvedLogo}
                  alt={DST_SITE.brandName}
                  className="w-11 h-11 rounded-full object-contain bg-white p-0.5"
                />
                <div>
                  <div className="text-base sm:text-lg font-extrabold text-white">
                    {DST_SITE.brandName}
                  </div>
                  <div className="text-sm text-blue-200">
                    Surabaya • Makassar • Banjarmasin
                  </div>
                </div>
              </div>
              <p className="text-sm sm:text-[15px] text-blue-100/85 leading-relaxed max-w-md">
                Layanan ekspedisi dan pengiriman kargo laut terpercaya lintas Kalimantan &amp; Sulawesi melalui kapal cepat Ro-Ro dan kontainer dengan pelacakan resi real-time.
              </p>
              <div className="space-y-2 text-sm sm:text-[15px]">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-white hover:text-[#FBBF24] font-semibold"
                >
                  <Phone className="w-4 h-4 text-[#FBBF24]" />
                  <span>
                    {DST_SITE.officePhone} / WA {DST_SITE.marketingWaDisplay}
                  </span>
                </a>
                <a
                  href={`mailto:${DST_SITE.email}`}
                  className="flex items-center gap-2 text-blue-100 hover:text-white"
                >
                  <Mail className="w-4 h-4 text-[#FBBF24]" />
                  <span>{DST_SITE.email}</span>
                </a>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3.5">
              <div className="text-sm font-bold uppercase tracking-wider text-white">
                Navigasi
              </div>
              <ul className="space-y-2.5 text-sm">
                {navItems.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-blue-100/85 hover:text-white transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3.5">
              <div className="text-sm font-bold uppercase tracking-wider text-white">
                Rute Pengiriman
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-sm">
                {DST_ROUTES.map((r) => (
                  <Link
                    key={r.slug}
                    href={`${basePath}/rute/${r.slug}`}
                    className="text-blue-100/85 hover:text-[#FBBF24] transition-colors"
                  >
                    {r.origin} – {r.destination}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* 3 Kantor Cabang Resmi */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {DST_BRANCHES.map((branch) => (
              <div key={branch.city} className="space-y-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#FBBF24] flex-shrink-0" />
                  <span className="font-bold text-white text-base">{branch.city}</span>
                  <span className="text-xs text-[#FBBF24] font-semibold">
                    • {branch.label}
                  </span>
                </div>
                <p className="text-sm text-blue-100/85 leading-relaxed">
                  {branch.address}
                </p>
                <div className="text-sm text-white font-semibold pt-0.5">
                  {branch.phone ? `Telp: ${branch.phone} • ` : ''}
                  WA: {branch.whatsapp}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-blue-200/85">
            <div>
              &copy; {new Date().getFullYear()} {DST_SITE.brandName}. All rights reserved.
            </div>
            <div>{DST_SITE.operatingHours}</div>
          </div>
        </div>
      </footer>

      {/* 1 Floating WA Popover "Kami Siap Bantu" (Clean JLogistik Style — Kanan Bawah Saja) */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
        {waOpen && (
          <div className="w-80 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
            <div className="px-4 py-3.5 bg-[#0B2C6F] text-white flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="text-sm font-extrabold">Kami Siap Bantu</div>
                  <div className="text-[11px] text-blue-100">
                    Tim marketing PT. DST siap membantu Anda
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup widget WhatsApp"
                onClick={() => setWaOpen(false)}
                className="p-1 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2 bg-slate-50">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200 hover:border-[#0B2C6F] shadow-xs transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/compro/about-ops.jpg"
                    alt="Marketing Pusat PT. DST"
                    className="w-10 h-10 rounded-full object-cover object-top border border-slate-200 flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900">
                      MARKETING PUSAT (SURABAYA)
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {DST_SITE.marketingWaDisplay} • Kalimantan &amp; Sulawesi
                    </div>
                  </div>
                </div>
                <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </span>
              </a>

              <div className="grid grid-cols-2 gap-2">
                {DST_BRANCHES.filter((b) => b.city !== 'Surabaya').map((b) => (
                  <a
                    key={b.city}
                    href={`${b.whatsappHref}?text=${encodeURIComponent(
                      `Halo PT. DST Cabang ${b.city}, saya mau konsultasi pengiriman barang.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#0B2C6F] text-left transition-colors"
                  >
                    <div className="text-[11px] font-extrabold text-slate-900">
                      Cabang {b.city}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {b.whatsapp}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setWaOpen((prev) => !prev)}
          aria-label="Hubungi Kami via WhatsApp"
          className="inline-flex items-center gap-2.5 px-5 h-12 rounded-full bg-[#0B2C6F] hover:bg-[#082052] text-white font-bold text-sm shadow-lg shadow-slate-900/25 transition-transform hover:scale-[1.02]"
        >
          <MessageCircle className="w-5 h-5 text-[#4ADE80]" />
          <span>Hubungi Kami</span>
        </button>
      </div>
    </div>
  );
}
