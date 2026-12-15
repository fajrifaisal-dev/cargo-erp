import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { ArrowRight, MessageCircle, Phone } from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { ComproHeroSlider } from '@/components/compro/ComproHeroSlider';
import { ComproTrackingBox } from '@/components/compro/ComproTrackingBox';
import { ComproFaqAccordion } from '@/components/compro/ComproFaqAccordion';
import { ScrollReveal } from '@/components/compro/ScrollReveal';
import {
  DST_BRANCHES,
  DST_FAQS,
  DST_PROCESS_STEPS,
  DST_ROUTES,
  DST_SERVICES,
  DST_SITE,
  buildMarketingWaUrl,
} from '@/lib/compro-data';
import {
  getPublicCompanyBrand,
  getPublishedBlogPosts,
} from '@/app/actions/blog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: `${DST_SITE.brandName} — ${DST_SITE.tagline}`,
  description: DST_SITE.description,
  openGraph: {
    title: `${DST_SITE.brandName} — Ekspedisi Surabaya Kalimantan & Sulawesi`,
    description: DST_SITE.description,
    url: DST_SITE.domain,
    siteName: DST_SITE.brandName,
    images: [{ url: `${DST_SITE.domain}/images/compro/hero-cargo.jpg` }],
    locale: 'id_ID',
    type: 'website',
  },
};

export default async function ComproHomePage() {
  const hdrs = await headers();
  const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '')
    .toLowerCase()
    .split(':')[0];
  const isPublicDomain =
    host === 'dutasaranatransportasi.com' ||
    host === 'www.dutasaranatransportasi.com';
  const basePath: '' | '/compro' = isPublicDomain ? '' : '/compro';

  const [brand, recentPosts] = await Promise.all([
    getPublicCompanyBrand(),
    getPublishedBlogPosts(4),
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: DST_SITE.brandName,
        url: DST_SITE.domain,
        logo: `${DST_SITE.domain}${DST_SITE.logoFallback}`,
        email: DST_SITE.email,
        telephone: DST_SITE.officePhone,
        department: DST_BRANCHES.map((b) => ({
          '@type': 'LocalBusiness',
          name: `${DST_SITE.brandName} — ${b.city}`,
          address: b.address,
          telephone: b.whatsapp,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: DST_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer,
          },
        })),
      },
    ],
  };

  return (
    <ComproShell logoUrl={brand?.logo_url} basePath={basePath}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 1. BRIGHT 2-SLIDE HERO SLIDER (Zero Dark Fog) */}
      <ComproHeroSlider />

      {/* 2. OVERLAPPING 2-TAB TRACKING & TARIFF WIDGET */}
      <section className="relative z-20 -mt-12 max-w-4xl mx-auto px-4 sm:px-6">
        <ComproTrackingBox />
      </section>

      {/* 3. TENTANG PT. DST — CLEAN 2 COLUMNS (JLogistik #3 Style) */}
      <section id="tentang" className="py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Tentang PT. Duta Sarana Transportasi
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Solusi logistik terpercaya untuk pengiriman kargo retail, kubikasi, kontainer, kendaraan, dan borongan antar pulau. Didukung armada darat serta kapal cepat Ro-Ro dan 3 kantor cabang resmi di Surabaya, Makassar, dan Banjarmasin untuk memastikan pengiriman lebih cepat, aman, dan transparan.
            </p>
            <div className="pt-1">
              <a
                href={buildMarketingWaUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 h-11 rounded-full bg-[#0B2C6F] hover:bg-[#082052] text-white font-bold text-sm transition-colors"
              >
                <span>Hubungi Kami</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-slate-100 group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/compro/about-ops.jpg"
                alt="Tim Operasional Gudang PT. Duta Sarana Transportasi"
                className="w-full aspect-[4/3] object-cover group-hover:scale-[1.02] transition-transform duration-500"
              />
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 4. LAYANAN UTAMA — CLEAN PHOTO CARDS (JLogistik #4 & UExpress #6 Style) */}
      <section id="layanan" className="py-20 bg-[#F8FAFC] border-y border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Layanan Kami
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Layanan Pengiriman Cargo Antar Pulau
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Pilihan armada dan skema pengiriman fleksibel untuk kebutuhan UMKM, distributor, hingga proyek industri.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {DST_SERVICES.map((srv) => (
              <div
                key={srv.id}
                className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={srv.image}
                    alt={srv.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-5 space-y-2">
                  <h3 className="text-base font-extrabold text-[#0B2C6F] group-hover:text-[#DC2626] transition-colors">
                    {srv.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {srv.shortDesc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* 5. PROSES PENGIRIMAN — ZIG-ZAG VERTICAL TIMELINE (JLogistik #4 Style) */}
      <section className="py-20 bg-white">
        <ScrollReveal className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Proses Pengiriman
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Mudah, Cepat, dan Transparan
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Alur pengiriman PT. Duta Sarana Transportasi dirancang praktis mulai dari konsultasi hingga barang diterima di tujuan.
            </p>
          </div>

          <div className="relative">
            {/* Vertical Center Line (Desktop) */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute left-1/2 top-2 bottom-2 w-0.5 -translate-x-1/2 bg-[#0B2C6F]/25"
            />
            {/* Vertical Left Line (Mobile) */}
            <div
              aria-hidden="true"
              className="md:hidden absolute left-4 top-2 bottom-2 w-0.5 bg-[#0B2C6F]/25"
            />

            <div className="space-y-6 md:space-y-4">
              {DST_PROCESS_STEPS.map((st, idx) => {
                const isLeft = idx % 2 === 0;
                return (
                  <div
                    key={st.step}
                    className="relative grid grid-cols-1 md:grid-cols-2 items-center"
                  >
                    {/* Dot Indicator */}
                    <span
                      aria-hidden="true"
                      className="absolute left-4 md:left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#0B2C6F] ring-4 ring-white border-2 border-[#DC2626]"
                    />

                    <div
                      className={`pl-10 md:pl-0 ${
                        isLeft
                          ? 'md:pr-10 md:text-right'
                          : 'md:col-start-2 md:pl-10 md:text-left'
                      }`}
                    >
                      <div className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 space-y-1.5">
                        <div className="text-xs font-black font-mono text-[#DC2626]">
                          TAHAP {st.step}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#0B2C6F]">
                          {st.title}
                        </h3>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {st.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 6. KOTA TUJUAN FAVORIT — CLEAN CARDS + DASHED DIVIDER (JLogistik #5 Style) */}
      <section id="rute" className="py-20 bg-[#F8FAFC] border-y border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Tujuan Populer
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Kirim ke Kota Tujuan Favorit
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Rute yang paling sering digunakan pelanggan kami dari Surabaya menuju Kalimantan &amp; Sulawesi lengkap dengan estimasi pelayaran.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {DST_ROUTES.map((route) => (
              <Link
                key={route.slug}
                href={`${basePath}/rute/${route.slug}`}
                className="group bg-white border border-slate-200/90 hover:border-[#0B2C6F] rounded-2xl p-5 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                    {route.island}
                  </span>
                  <div className="text-xs text-slate-500 pt-1">
                    Ekspedisi dari {route.origin} ke
                  </div>
                  <div className="text-xl font-extrabold text-[#0B2C6F] group-hover:text-[#DC2626] transition-colors">
                    {route.destination}
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    Estimasi {route.estimatedDays}
                  </div>
                </div>

                <div className="mt-4 pt-3.5 border-t border-dashed border-slate-200 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    Armada &amp; Tarif
                  </div>
                  <div className="text-xs text-slate-700 font-medium">
                    {route.vesselType}
                  </div>
                  <div className="text-xs font-bold text-[#C59638] inline-flex items-center gap-1 pt-1">
                    <span>
                      {route.startingRateLabel || 'Lihat detail & tanya tarif'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <p className="text-center text-xs text-slate-500">
            * Tarif dapat berubah sesuai jenis barang, berat/kubikasi, dan jadwal keberangkatan kapal.
          </p>
        </ScrollReveal>
      </section>

      {/* 7. TIM MARKETING KAMI (Clean Corporate Version of LineExpress #7 + UExpress #8) */}
      <section className="py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Konsultasi Langsung
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Hubungi Tim Marketing PT. DST
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Tanya tarif terbaru, jadwal kapal cepat Ro-Ro, atau estimasi kubikasi barang Anda. <strong>Dibalas langsung oleh staf kami, bukan bot.</strong>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DST_BRANCHES.map((branch) => (
              <div
                key={branch.city}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between space-y-5"
              >
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/compro/about-ops.jpg"
                    alt={`Tim Marketing ${branch.city} PT. DST`}
                    className="w-16 h-16 rounded-full object-cover object-top border-2 border-[#0B2C6F]/15 flex-shrink-0"
                  />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">
                      {branch.label}
                    </div>
                    <div className="text-lg font-extrabold text-[#0B2C6F]">
                      Tim {branch.city}
                    </div>
                    <div className="text-xs font-semibold text-slate-600 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{branch.whatsapp}</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  {branch.address}
                </p>

                <a
                  href={`${branch.whatsappHref}?text=${encodeURIComponent(
                    `Halo PT. DST ${branch.city}, saya dapat info dari website dutasaranatransportasi.com, mau konsultasi tarif pengiriman.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp {branch.city}</span>
                </a>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* 8. ARTIKEL & TIPS PENGIRIMAN (JLogistik #7 Style) */}
      <section className="py-20 bg-[#F8FAFC] border-t border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
                Artikel &amp; Berita Logistik
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2C6F] tracking-tight">
                Artikel &amp; Tips Pengiriman
              </h2>
              <p className="text-sm text-slate-500">
                Dapatkan informasi terbaru seputar ekspedisi, estimasi pelayaran, dan panduan kirim barang.
              </p>
            </div>
            <Link
              href={`${basePath}/blog`}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0B2C6F] hover:text-[#DC2626] transition-colors"
            >
              <span>Lihat semua artikel</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentPosts.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">
              Belum ada artikel terbaru saat ini. Nantikan informasi pengiriman dan berita logistik dari PT. Duta Sarana Transportasi.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {recentPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`${basePath}/blog/${post.slug}`}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex flex-col"
                >
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.cover_image_url || '/images/compro/hero-cargo.jpg'}
                      alt={post.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-slate-500 font-medium">
                        {post.category || 'Artikel'} /{' '}
                        {new Intl.DateTimeFormat('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }).format(
                          new Date(post.published_at || post.created_at)
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-[#0B2C6F] group-hover:text-[#DC2626] transition-colors line-clamp-2">
                        {post.title}
                      </h3>
                      {post.excerpt && (
                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          {post.excerpt}
                        </p>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 9. FAQ ACCORDION (Clean Spacious JLogistik #6 Style) */}
      <section className="py-20 bg-white border-t border-slate-200/80">
        <ScrollReveal className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              FAQ
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Pertanyaan umum seputar layanan pengiriman PT. Duta Sarana Transportasi.
            </p>
          </div>

          <ComproFaqAccordion faqs={DST_FAQS} />
        </ScrollReveal>
      </section>
    </ComproShell>
  );
}
