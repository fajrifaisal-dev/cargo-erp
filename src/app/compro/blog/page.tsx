import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { ArrowRight, Newspaper } from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { DST_SITE } from '@/lib/compro-data';
import {
  getPublicCompanyBrand,
  getPublishedBlogPosts,
} from '@/app/actions/blog';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Artikel & Berita Logistik | PT. Duta Sarana Transportasi',
  description:
    'Artikel berita logistik, panduan pengiriman cargo Surabaya ke Kalimantan & Sulawesi, serta tips ekspedisi kapal cepat Ro-Ro dari PT. DST.',
  alternates: {
    canonical: '/blog',
  },
};

export default async function ComproBlogListPage() {
  const hdrs = await headers();
  const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '')
    .toLowerCase()
    .split(':')[0];
  const isPublicDomain =
    host === 'dutasaranatransportasi.com' ||
    host === 'www.dutasaranatransportasi.com';
  const basePath: '' | '/compro' = isPublicDomain ? '' : '/compro';

  const [brand, posts] = await Promise.all([
    getPublicCompanyBrand(),
    getPublishedBlogPosts(),
  ]);

  return (
    <ComproShell logoUrl={brand?.logo_url} basePath={basePath}>
      <section className="bg-[#F8FAFC] border-b border-slate-200/80 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link href={basePath || '/'} className="hover:text-[#0B2C6F]">
              Beranda
            </Link>
            <span>/</span>
            <span className="text-[#0B2C6F]">Artikel</span>
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
            <Newspaper className="w-4 h-4" />
            <span>Blog &amp; Informasi</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#0B2C6F] tracking-tight">
            Berita Logistik &amp; Panduan Pengiriman Cargo
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Informasi terbaru seputar jadwal pelayaran, tips packing kargo aman, dan panduan pengiriman antar pulau dari Surabaya ke Kalimantan &amp; Sulawesi.
          </p>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {posts.length === 0 ? (
            <div className="p-12 rounded-3xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <div className="text-base font-bold text-slate-900">
                Belum ada artikel terbaru saat ini
              </div>
              <p className="text-sm text-slate-500">
                Nantikan berita logistik, jadwal pelayaran, dan panduan pengiriman terbaru dari PT. Duta Sarana Transportasi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {posts.map((post) => (
                <Link
                  key={post.id}
                  href={`${basePath}/blog/${post.slug}`}
                  className="group bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
                >
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.cover_image_url || '/images/compro/hero-cargo.jpg'}
                      alt={post.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 font-semibold">
                        <span className="text-[#DC2626] font-bold">
                          {post.category || 'Berita Logistik'}
                        </span>
                        <span>•</span>
                        <span>
                          {new Intl.DateTimeFormat('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          }).format(
                            new Date(post.published_at || post.created_at)
                          )}
                        </span>
                      </div>
                      <h2 className="text-base font-extrabold text-slate-900 group-hover:text-[#DC2626] transition-colors line-clamp-2">
                        {post.title}
                      </h2>
                      {post.excerpt && (
                        <p className="text-xs sm:text-sm text-slate-600 line-clamp-3 leading-relaxed">
                          {post.excerpt}
                        </p>
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#DC2626] inline-flex items-center gap-1 pt-1">
                      Baca artikel <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </ComproShell>
  );
}
