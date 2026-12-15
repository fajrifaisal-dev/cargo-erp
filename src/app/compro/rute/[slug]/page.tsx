import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { ComproTrackingBox } from '@/components/compro/ComproTrackingBox';
import { ComproFaqAccordion } from '@/components/compro/ComproFaqAccordion';
import { ScrollReveal } from '@/components/compro/ScrollReveal';
import {
  ComproFaq,
  DST_ROUTES,
  DST_SITE,
  buildMarketingWaUrl,
  getRouteBySlug,
} from '@/lib/compro-data';
import { getPublicCompanyBrand } from '@/app/actions/blog';

export const revalidate = 3600;

interface RouteDetailPageProps {
  params: Promise<{ slug: string }>;
}

const ACCEPTED_CARGO_ITEMS = [
  'Kargo Retail & Barang Dagangan',
  'Material Bangunan & Proyek',
  'Furniture & Barang Pindahan',
  'Mesin & Sparepart Industri',
  'Pengiriman Mobil & Sepeda Motor',
  'Alat Berat & Muatan Kontainer',
] as const;

export async function generateStaticParams() {
  return DST_ROUTES.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({
  params,
}: RouteDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const route = getRouteBySlug(slug);
  if (!route) {
    return { title: `Rute Tidak Ditemukan — ${DST_SITE.brandName}` };
  }
  const title = `Ekspedisi ${route.origin} ke ${route.destination} | PT. DST`;
  const description = `Kirim cargo ${route.origin} ke ${route.destination} via ${route.vesselType}, estimasi ${route.estimatedDays}. ${route.minWeight}. Cek tarif via WA PT. DST.`;
  return {
    title,
    description,
    alternates: {
      canonical: `/rute/${route.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `${DST_SITE.domain}/rute/${route.slug}`,
      images: [{ url: `${DST_SITE.domain}/images/compro/service-roro.jpg` }],
      type: 'website',
    },
  };
}

export default async function ComproRouteDetailPage({
  params,
}: RouteDetailPageProps) {
  const { slug } = await params;
  const route = getRouteBySlug(slug);
  if (!route) notFound();

  const hdrs = await headers();
  const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '')
    .toLowerCase()
    .split(':')[0];
  const isPublicDomain =
    host === 'dutasaranatransportasi.com' ||
    host === 'www.dutasaranatransportasi.com';
  const basePath: '' | '/compro' = isPublicDomain ? '' : '/compro';

  const brand = await getPublicCompanyBrand();
  const waHref = buildMarketingWaUrl(
    `Halo PT. DST, saya melihat layanan rute ${route.origin} ke ${route.destination} di website dutasaranatransportasi.com, mau tanya penawaran tarif & jadwal kapal terdekat.`
  );
  const otherRoutes = DST_ROUTES.filter((r) => r.slug !== route.slug).slice(0, 4);

  const summaryRows = [
    { label: 'Tujuan', value: `${route.destination} (${route.island})` },
    { label: 'Asal Keberangkatan', value: `${route.origin} (Tanjung Perak)` },
    {
      label: 'Skema Tarif',
      value: route.startingRateLabel || 'Per Kg / Kubikasi / Borongan',
    },
    { label: 'Minimal Kirim', value: route.minWeight },
    { label: 'Estimasi Pelayaran', value: route.estimatedDays },
    { label: 'Armada & Layanan', value: route.vesselType },
    { label: 'Jemput Muatan', value: 'Tersedia (Surabaya & Sekitarnya)' },
  ];

  const routeFaqs: ComproFaq[] = [
    {
      question: `Berapa ongkos kirim dari ${route.origin} ke ${route.destination}?`,
      answer: `Tarif pengiriman ke ${route.destination} dihitung secara transparan berdasarkan berat aktual (Kg), volume kubikasi (CBM), atau skema borongan proyek/kontainer sesuai jenis barang Anda. Hubungi tim marketing kami via WhatsApp dengan info jenis barang dan perkiraan berat/dimensi untuk mendapatkan penawaran harga terbaik hari ini.`,
    },
    {
      question: `Berapa minimal berat kiriman ke ${route.destination}?`,
      answer: `Untuk layanan kargo retail reguler minimal pengiriman adalah 50 Kg. Jika barang Anda berukuran besar namun ringan, kami juga menyediakan perhitungan kubikasi (CBM) serta skema borongan untuk pindahan atau muatan proyek.`,
    },
    {
      question: `Berapa lama pengiriman sampai ke ${route.destination}?`,
      answer: `Estimasi waktu tempuh dari ${route.origin} menuju ${route.destination} adalah sekitar ${route.estimatedDays} menggunakan ${route.vesselType}, terhitung sejak jadwal keberangkatan kapal dari Pelabuhan Tanjung Perak.`,
    },
    {
      question: 'Apakah barang bisa dijemput dari alamat saya?',
      answer: `Ya, kami menyediakan layanan penjemputan barang (door to door / pickup) untuk area Surabaya, Sidoarjo, Gresik, dan sekitarnya. Anda juga dapat mengantar langsung barang ke gudang kantor pusat kami di Jl. Pesapen Kali No. 31, Surabaya.`,
    },
    {
      question: `Barang apa saja yang bisa dikirim ke ${route.destination}?`,
      answer: `Kami melayani pengiriman barang dagangan/retail, material bangunan & proyek, mesin & sparepart industri, furniture, barang pindahan rumah/kantor, hingga kendaraan (mobil & sepeda motor) serta alat berat — selama tidak termasuk barang terlarang atau berbahaya sesuai regulasi pelayaran.`,
    },
    {
      question: 'Apakah kiriman bisa diasuransikan dan dipacking aman?',
      answer: `Ya, tersedia opsi layanan packing tambahan (packing kayu, karung, atau wrapping standar pelayaran) serta perlindungan asuransi pengiriman untuk barang bernilai tinggi agar pengiriman menuju ${route.destination} semakin aman dan tenang.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        name: `Ekspedisi Cargo ${route.origin} ke ${route.destination}`,
        provider: {
          '@type': 'Organization',
          name: DST_SITE.brandName,
          url: DST_SITE.domain,
        },
        areaServed: route.destination,
        description: route.summary,
      },
      {
        '@type': 'FAQPage',
        mainEntity: routeFaqs.map((f) => ({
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

      {/* 1. CLEAN 2-COLUMN ROUTE HEADER WITH RINGKASAN LAYANAN CARD */}
      <section className="bg-[#F8FAFC] border-b border-slate-200/80 py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {/* Breadcrumb */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
            <Link href={basePath || '/'} className="hover:text-[#0B2C6F]">
              Beranda
            </Link>
            <span>/</span>
            <Link
              href={`${basePath || '/'}#rute`}
              className="hover:text-[#0B2C6F]"
            >
              Ekspedisi ke {route.island}
            </Link>
            <span>/</span>
            <span className="text-[#0B2C6F]">
              Ekspedisi ke {route.destination}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Left Column: Title, Summary & Actions */}
            <div className="lg:col-span-7 space-y-5 pt-1">
              <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
                Spesialis Antar Pulau • {route.island}
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold text-[#0B2C6F] tracking-tight leading-[1.15]">
                Ekspedisi {route.origin} ke{' '}
                <span className="text-[#DC2626]">{route.destination}</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                {route.summary} Tersedia layanan door to door, penjemputan area
                Surabaya &amp; sekitarnya, serta perhitungan tarif fleksibel
                berdasarkan berat (Kg), kubikasi (CBM), maupun borongan.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 h-12 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm shadow-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Cek Tarif via WhatsApp</span>
                </a>
                <Link
                  href={`${basePath || '/'}#rute`}
                  className="inline-flex items-center gap-1.5 px-5 h-12 rounded-full bg-white hover:bg-slate-100 text-[#0B2C6F] border border-slate-300 font-bold text-sm transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Semua Rute</span>
                </Link>
              </div>
            </div>

            {/* Right Column: Ringkasan Layanan Table Card */}
            <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-md shadow-blue-950/5 overflow-hidden">
              <div className="h-1 w-full bg-gradient-to-r from-[#0B2C6F] via-[#DC2626] to-[#EAB308]" />
              <div className="p-5 sm:p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0B2C6F]">
                  Ringkasan Layanan
                </h2>
                <dl className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {summaryRows.map((row) => (
                    <div
                      key={row.label}
                      className="py-2.5 flex items-start justify-between gap-4"
                    >
                      <dt className="font-semibold text-slate-500 shrink-0">
                        {row.label}
                      </dt>
                      <dd className="font-bold text-slate-900 text-right">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. DETAIL LAYANAN, JENIS BARANG & STICKY CTA */}
      <section className="py-16 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-3">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2C6F] tracking-tight">
                  Layanan Pengiriman ke {route.destination}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  PT. Duta Sarana Transportasi melayani pengiriman barang rutin
                  dari {route.origin} menuju {route.destination} menggunakan{' '}
                  <strong className="text-slate-900">{route.vesselType}</strong>{' '}
                  dengan estimasi pelayaran{' '}
                  <strong className="text-slate-900">
                    {route.estimatedDays}
                  </strong>
                  . Setiap pengiriman dilengkapi nomor resi online sehingga Anda
                  dapat memantau posisi barang kapan saja.
                </p>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/compro/service-roro.jpg"
                  alt={`Pengiriman Kapal Ro-Ro ${route.origin} ke ${route.destination}`}
                  className="w-full aspect-[16/10] object-cover"
                />
              </div>

              {/* Keunggulan Rute */}
              <div className="space-y-3">
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B2C6F]">
                  Keunggulan Rute {route.origin} – {route.destination}
                </h3>
                <ul className="space-y-2.5">
                  {route.highlights.map((h) => (
                    <li
                      key={h}
                      className="flex items-start gap-2.5 text-sm text-slate-700"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 flex-shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Jenis Barang yang Dapat Dikirim */}
              <div className="space-y-3">
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B2C6F]">
                  Jenis Barang yang Dapat Dikirim
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ACCEPTED_CARGO_ITEMS.map((item) => (
                    <div
                      key={item}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex items-center gap-2.5 text-sm font-semibold text-slate-800"
                    >
                      <Box className="w-4 h-4 text-[#0B2C6F] shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Sticky Pricing Consultation Box */}
            <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-md overflow-hidden sticky top-24">
              <div className="h-1 w-full bg-gradient-to-r from-[#0B2C6F] via-[#DC2626] to-[#EAB308]" />
              <div className="p-6 sm:p-7 space-y-4">
                <div className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#DC2626]">
                  Konsultasi Tarif &amp; Jadwal Kapal
                </div>
                <div className="text-2xl font-extrabold text-[#0B2C6F]">
                  {route.startingRateLabel || 'Hubungi Marketing Kami'}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Kirim info jenis barang, perkiraan berat (Kg) atau dimensi
                  (P × L × T) untuk rute{' '}
                  <strong className="text-slate-900">
                    {route.origin} – {route.destination}
                  </strong>
                  . Tim marketing kami segera menghitungkan tarif terbaik untuk
                  Anda.
                </p>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <span>
                    Tersedia opsi <strong>packing aman</strong>,{' '}
                    <strong>asuransi kargo</strong>, dan kerja sama{' '}
                    <strong>termin pembayaran (B2B)</strong>.
                  </span>
                </div>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Minta Penawaran via WhatsApp</span>
                </a>
                <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
                  * Tarif menyesuaikan jenis barang, berat/kubikasi (CBM),
                  layanan pickup/delivery, dan jadwal keberangkatan kapal.
                </p>
              </div>
            </div>
          </div>

          {/* 3. ROUTE-SPECIFIC FAQ ACCORDION (6 Pertanyaan Umum Rute) */}
          <div className="max-w-4xl mx-auto space-y-6 pt-4 border-t border-slate-200/80">
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
                Pertanyaan Umum Rute {route.destination}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2C6F] tracking-tight">
                FAQ Ekspedisi {route.origin} ke {route.destination}
              </h2>
            </div>

            <ComproFaqAccordion faqs={routeFaqs} />
          </div>

          {/* 4. INLINE TRACKING & TARIFF WIDGET */}
          <div className="max-w-4xl mx-auto">
            <ComproTrackingBox />
          </div>

          {/* 5. OTHER ROUTES INTERNAL LINKING */}
          <div className="space-y-4 pt-2 border-t border-slate-200/80">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0B2C6F]">
              Rute Pengiriman Populer Lainnya
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {otherRoutes.map((r) => (
                <Link
                  key={r.slug}
                  href={`${basePath}/rute/${r.slug}`}
                  className="group p-4 rounded-2xl bg-[#F8FAFC] hover:bg-white border border-slate-200 hover:border-[#0B2C6F] hover:shadow-sm transition-all flex items-center justify-between text-sm font-bold text-[#0B2C6F]"
                >
                  <span>
                    {r.origin} → {r.destination}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#DC2626] group-hover:translate-x-0.5 transition-transform" />
                </Link>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </section>
    </ComproShell>
  );
}
