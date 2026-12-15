import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Package,
  Scale,
  Ship,
  Truck,
} from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { ScrollReveal } from '@/components/compro/ScrollReveal';
import {
  DST_PROCESS_STEPS,
  DST_ROUTES,
  DST_SERVICES,
  DST_SITE,
  buildMarketingWaUrl,
} from '@/lib/compro-data';
import { getPublicCompanyBrand } from '@/app/actions/blog';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Layanan Ekspedisi Cargo | PT. Duta Sarana Transportasi',
  description:
    'Layanan ekspedisi PT. DST: Kapal Cepat Ro-Ro, Kontainer FCL/LCL, kirim mobil & motor, serta kargo retail, kubikasi, dan proyek antar pulau.',
  alternates: {
    canonical: '/layanan',
  },
};

const TARIFF_SCHEMES = [
  {
    icon: Scale,
    title: 'Kargo Retail (Per Kg)',
    desc: 'Minimal pengiriman 50 Kg dengan perhitungan berat aktual atau volumetrik yang transparan.',
  },
  {
    icon: Package,
    title: 'Kubikasi (Per CBM)',
    desc: 'Cocok untuk barang berukuran besar namun ringan seperti furniture, plastik, atau kemasan dus.',
  },
  {
    icon: Truck,
    title: 'Borongan / Proyek',
    desc: 'Penawaran khusus 1 truk penuh (CDD/Fuso/Tronton) atau pengiriman rutin material proyek & distributor.',
  },
  {
    icon: Ship,
    title: 'Kontainer FCL / LCL',
    desc: 'Pilihan kontainer 20 Feet & 40 Feet bersegel resmi untuk keamanan maksimal kargo bernilai tinggi.',
  },
] as const;

export default async function ComproServicesPage() {
  const hdrs = await headers();
  const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '')
    .toLowerCase()
    .split(':')[0];
  const isPublicDomain =
    host === 'dutasaranatransportasi.com' ||
    host === 'www.dutasaranatransportasi.com';
  const basePath: '' | '/compro' = isPublicDomain ? '' : '/compro';
  const homeHref = basePath || '/';

  const brand = await getPublicCompanyBrand();

  return (
    <ComproShell logoUrl={brand?.logo_url} basePath={basePath}>
      {/* Clean Page Header */}
      <section className="bg-[#F8FAFC] border-b border-slate-200/80 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link href={homeHref} className="hover:text-[#0B2C6F]">
              Beranda
            </Link>
            <span>/</span>
            <span className="text-[#0B2C6F]">Layanan</span>
          </div>
          <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
            Layanan PT. DST
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#0B2C6F] tracking-tight">
            Solusi Lengkap Pengiriman Barang Antar Pulau
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Melayani pengiriman kargo laut via Kapal Cepat Ro-Ro, kontainer FCL/LCL, jasa kirim kendaraan, hingga penanganan proyek dari Surabaya menuju Kalimantan &amp; Sulawesi.
          </p>
        </div>
      </section>

      {/* Detailed Service Cards */}
      <section className="py-16 sm:py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {DST_SERVICES.map((srv) => (
              <div
                key={srv.id}
                className="group rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col"
              >
                <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={srv.image}
                    alt={srv.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B2C6F]">
                      {srv.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {srv.shortDesc}
                    </p>
                    <ul className="space-y-1.5 pt-1">
                      {srv.highlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2">
                    <a
                      href={buildMarketingWaUrl(
                        `Halo PT. DST, saya ingin konsultasi & tanya tarif untuk layanan "${srv.title}".`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Tanya Tarif Layanan Ini</span>
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Skema Perhitungan Tarif */}
      <section className="py-16 bg-[#F8FAFC] border-y border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Skema Pengiriman
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Fleksibel Sesuai Karakteristik Barang Anda
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TARIFF_SCHEMES.map((item) => (
              <div
                key={item.title}
                className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-[#0B2C6F]/10 text-[#0B2C6F] flex items-center justify-center">
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-[#0B2C6F]">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Proses Kirim Barang (4 Langkah) */}
      <section className="py-16 sm:py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Proses Kirim Barang
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Bagaimana Proses Pengirimannya?
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Cukup 4 langkah sederhana untuk mengirim kargo Anda dari Surabaya ke seluruh tujuan Kalimantan &amp; Sulawesi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {DST_PROCESS_STEPS.map((st) => (
              <div
                key={st.step}
                className="p-6 rounded-2xl bg-[#F8FAFC] border border-slate-200/90 space-y-2.5"
              >
                <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#0B2C6F] text-[#FBBF24] font-mono text-sm font-black">
                  {st.step}
                </div>
                <h3 className="text-base font-extrabold text-[#0B2C6F]">
                  {st.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {st.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Quick Links to Popular Routes */}
          <div className="pt-6 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-extrabold text-[#0B2C6F]">
                Lihat detail estimasi rute populer kami:
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                {DST_ROUTES.slice(0, 6).map((r) => (
                  <Link
                    key={r.slug}
                    href={`${basePath}/rute/${r.slug}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-[#0B2C6F] text-slate-700 hover:text-white text-xs font-bold transition-colors"
                  >
                    <span>
                      {r.origin} – {r.destination}
                    </span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>
    </ComproShell>
  );
}
