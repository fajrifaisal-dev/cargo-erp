import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, MessageCircle, User } from 'lucide-react';
import { ComproShell } from '@/components/compro/ComproShell';
import { SafeArticleBody } from '@/components/compro/SafeArticleBody';
import { DST_SITE, buildMarketingWaUrl } from '@/lib/compro-data';
import {
  getPublicCompanyBrand,
  getPublishedBlogPostBySlug,
} from '@/app/actions/blog';

export const revalidate = 60;

interface BlogDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BlogDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) {
    return { title: `Artikel Tidak Ditemukan — ${DST_SITE.brandName}` };
  }

  const title = post.meta_title || `${post.title} — ${DST_SITE.brandName}`;
  const description =
    post.meta_description ||
    post.excerpt ||
    post.content.slice(0, 155).replace(/\s+/g, ' ').trim();
  const ogImage = post.cover_image_url
    ? post.cover_image_url.startsWith('http')
      ? post.cover_image_url
      : `${DST_SITE.domain}${post.cover_image_url}`
    : `${DST_SITE.domain}/images/compro/hero-cargo.jpg`;

  return {
    title,
    description,
    alternates: {
      canonical: `/blog/${post.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `${DST_SITE.domain}/blog/${post.slug}`,
      images: [{ url: ogImage }],
      type: 'article',
      publishedTime: post.published_at || post.created_at,
    },
  };
}

export default async function ComproBlogDetailPage({
  params,
}: BlogDetailPageProps) {
  const { slug } = await params;
  const [brand, post] = await Promise.all([
    getPublicCompanyBrand(),
    getPublishedBlogPostBySlug(slug),
  ]);

  if (!post) notFound();

  const hdrs = await headers();
  const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '')
    .toLowerCase()
    .split(':')[0];
  const isPublicDomain =
    host === 'dutasaranatransportasi.com' ||
    host === 'www.dutasaranatransportasi.com';
  const basePath: '' | '/compro' = isPublicDomain ? '' : '/compro';

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.meta_description || post.excerpt || undefined,
    image: post.cover_image_url || `${DST_SITE.domain}/images/compro/hero-cargo.jpg`,
    datePublished: post.published_at || post.created_at,
    dateModified: post.updated_at,
    author: {
      '@type': 'Organization',
      name: DST_SITE.brandName,
    },
    publisher: {
      '@type': 'Organization',
      name: DST_SITE.brandName,
    },
  };

  return (
    <ComproShell logoUrl={brand?.logo_url} basePath={basePath}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <article className="py-12 sm:py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
          <Link
            href={`${basePath}/blog`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Artikel</span>
          </Link>

          <div className="space-y-3">
            <span className="inline-block px-3 py-1 rounded-full bg-red-50 text-[#DC2626] text-xs font-bold">
              {post.category || 'Berita Logistik'}
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 leading-tight tracking-tight">
              {post.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                {post.author_name || 'Tim Redaksi PT. DST'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {new Intl.DateTimeFormat('id-ID', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date(post.published_at || post.created_at))}
              </span>
            </div>
          </div>

          {post.cover_image_url && (
            <div className="rounded-3xl overflow-hidden border border-slate-200 bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.cover_image_url}
                alt={post.title}
                className="w-full max-h-[420px] object-cover"
              />
            </div>
          )}

          <div className="pt-2">
            <SafeArticleBody content={post.content} />
          </div>

          {/* Contextual Marketing WA CTA */}
          <div className="mt-10 p-6 rounded-3xl bg-[#0F172A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-base font-extrabold">
                Butuh Penawaran Pengiriman ke Kalimantan atau Sulawesi?
              </div>
              <p className="text-xs sm:text-sm text-slate-300">
                Hubungi tim marketing PT. Duta Sarana Transportasi langsung via WhatsApp.
              </p>
            </div>
            <a
              href={buildMarketingWaUrl(
                `Halo PT. DST, saya baru membaca artikel "${post.title}" di website, mau konsultasi tarif pengiriman.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm flex-shrink-0 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat WhatsApp</span>
            </a>
          </div>
        </div>
      </article>
    </ComproShell>
  );
}
