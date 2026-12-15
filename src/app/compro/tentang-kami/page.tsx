import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import {
  Building2,
  CheckCircle2,
  Compass,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Ship,
  Target,
  Users,
} from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { ScrollReveal } from '@/components/compro/ScrollReveal';
import {
  DST_BRANCHES,
  DST_SITE,
  buildMarketingWaUrl,
} from '@/lib/compro-data';
import { getPublicCompanyBrand } from '@/app/actions/blog';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Tentang Kami | PT. Duta Sarana Transportasi',
  description:
    'Profil PT. Duta Sarana Transportasi, ekspedisi kapal cepat Ro-Ro & kontainer Surabaya ke Kalimantan dan Sulawesi dengan 3 kantor cabang resmi.',
  alternates: {
    canonical: '/tentang-kami',
  },
};

const CORE_VALUES = [
  {
    icon: ShieldCheck,
    title: 'Integritas & Amanah',
    desc: 'Menjaga transparansi biaya, kelengkapan dokumen pengiriman, serta keamanan barang sejak penjemputan hingga serah terima.',
  },
  {
    icon: Ship,
    title: 'Jadwal Kapal Terukur',
    desc: 'Mengutamakan armada kapal cepat Ro-Ro dan kontainer dengan jadwal pelayaran rutin dari Pelabuhan Tanjung Perak.',
  },
  {
    icon: Building2,
    title: '3 Cabang Operasional Resmi',
    desc: 'Didukung kantor dan gudang resmi di Surabaya, Makassar, dan Banjarmasin sehingga koordinasi bongkar muat lebih cepat.',
  },
  {
    icon: Users,
    title: 'Layanan Responsif',
    desc: 'Komunikasi langsung dengan staf marketing dan operasional berpengalaman — cepat tanggap tanpa antrean bot.',
  },
] as const;

export default async function ComproAboutPage() {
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
            <span className="text-[#0B2C6F]">Tentang Kami</span>
          </div>
          <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
            {DST_SITE.brandName}
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#0B2C6F] tracking-tight">
            Tentang Kami
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Mitra ekspedisi laut dan darat terpercaya untuk distribusi bisnis, proyek, dan pengiriman barang antar pulau dari Surabaya menuju Kalimantan &amp; Sulawesi.
          </p>
        </div>
      </section>

      {/* Company Overview */}
      <section className="py-16 sm:py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#DC2626]">
              Profil Perusahaan
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight leading-tight">
              Solusi Pengiriman Cargo Antar Pulau yang Cepat, Aman, dan Transparan
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              <strong>PT. Duta Sarana Transportasi (PT. DST)</strong> bergerak di bidang jasa ekspedisi dan transportasi logistik nasional yang berfokus pada jalur utama Surabaya menuju seluruh kota besar di Kalimantan dan Sulawesi.
            </p>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Dengan dukungan armada darat, kapal cepat Ro-Ro, layanan kontainer FCL/LCL, serta sistem pelacakan resi pengiriman digital secara real-time, kami membantu distributor, UMKM, dan kontraktor proyek mengirim barang tepat waktu dengan biaya kompetitif.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                'Kargo Retail (Min. 50 Kg) & Kubikasi',
                'Pengiriman Kendaraan & Alat Berat',
                'Sistem Tracking Resi Online',
                'Bukti Serah Terima (POD) Resmi',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/compro/about-ops.jpg"
                alt="Tim Operasional Gudang PT. Duta Sarana Transportasi"
                loading="lazy"
                decoding="async"
                className="w-full aspect-[4/3] object-cover"
              />
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Visi & Misi */}
      <section className="py-16 bg-[#F8FAFC] border-y border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-7 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-[#0B2C6F]/10 text-[#0B2C6F] flex items-center justify-center">
              <Compass className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-extrabold text-[#0B2C6F]">Visi Kami</h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Menjadi perusahaan jasa ekspedisi laut dan darat pilihan utama di Indonesia Timur yang dikenal atas ketepatan jadwal pelayaran, keamanan muatan, dan transparansi informasi pengiriman.
            </p>
          </div>

          <div className="p-7 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="w-11 h-11 rounded-xl bg-red-50 text-[#DC2626] flex items-center justify-center">
              <Target className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-extrabold text-[#0B2C6F]">Misi Kami</h2>
            <ul className="space-y-2 text-sm sm:text-base text-slate-600 leading-relaxed list-disc pl-5">
              <li>
                Menyediakan solusi pengiriman fleksibel mulai dari retail, kubikasi, kontainer, hingga proyek borongan.
              </li>
              <li>
                Memastikan penanganan barang profesional di setiap kantor cabang Surabaya, Makassar, dan Banjarmasin.
              </li>
              <li>
                Memberikan kemudahan pemantauan status pengiriman melalui resi digital yang akurat.
              </li>
            </ul>
          </div>
        </ScrollReveal>
      </section>

      {/* Nilai Perusahaan */}
      <section className="py-16 sm:py-20 bg-white">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Komitmen Layanan
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              Nilai yang Kami Pegang
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {CORE_VALUES.map((val) => (
              <div
                key={val.title}
                className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:shadow-md hover:-translate-y-1 transition-all duration-300 space-y-3"
              >
                <div className="w-11 h-11 rounded-xl bg-[#0B2C6F] text-[#FBBF24] flex items-center justify-center">
                  <val.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-[#0B2C6F]">
                  {val.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {val.desc}
                </p>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* 3 Kantor Cabang Resmi */}
      <section className="py-16 bg-[#F8FAFC] border-t border-slate-200/80">
        <ScrollReveal className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
              Jaringan Operasional
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0B2C6F] tracking-tight">
              3 Kantor Cabang Resmi PT. DST
            </h2>
            <p className="text-sm sm:text-base text-slate-500">
              Kunjungi kantor operasional atau hubungi tim marketing cabang kami untuk konsultasi pengiriman.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DST_BRANCHES.map((branch) => (
              <div
                key={branch.city}
                className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#DC2626]">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{branch.label}</span>
                  </div>
                  <h3 className="text-xl font-extrabold text-[#0B2C6F]">
                    Cabang {branch.city}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {branch.address}
                  </p>
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 pt-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {branch.phone ? `${branch.phone} / ` : ''}WA {branch.whatsapp}
                    </span>
                  </div>
                </div>

                <a
                  href={`${branch.whatsappHref}?text=${encodeURIComponent(
                    `Halo PT. DST Cabang ${branch.city}, saya mau konsultasi pengiriman barang.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl bg-[#0B2C6F] hover:bg-[#082052] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Hubungi Cabang {branch.city}</span>
                </a>
              </div>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Bottom Navy CTA Banner */}
      <section className="py-16 bg-white">
        <ScrollReveal className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0B2C6F] text-white px-6 py-12 sm:px-12 text-center space-y-5 shadow-xl shadow-blue-950/15">
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
              Siap Mengirim Barang Bersama PT. DST?
            </h2>
            <p className="text-sm sm:text-base text-blue-100 max-w-2xl mx-auto leading-relaxed">
              Tim marketing kami siap membantu menghitung estimasi ongkir, jadwal kapal cepat Ro-Ro, serta rekomendasi kemasan terbaik untuk barang Anda.
            </p>
            <div className="pt-2">
              <a
                href={buildMarketingWaUrl(
                  'Halo PT. DST, saya sudah membaca profil perusahaan dan ingin konsultasi pengiriman kargo.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-7 h-12 rounded-full bg-white hover:bg-slate-100 text-[#0B2C6F] font-extrabold text-sm shadow-md transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#DC2626]" />
                <span>Konsultasi Sekarang</span>
              </a>
            </div>
          </div>
        </ScrollReveal>
      </section>
    </ComproShell>
  );
}
