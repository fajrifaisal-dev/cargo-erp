import type { MetadataRoute } from 'next';
import { DST_ROUTES, DST_SITE } from '@/lib/compro-data';
import { getPublishedBlogPosts } from '@/app/actions/blog';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const posts = await getPublishedBlogPosts();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: DST_SITE.domain,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${DST_SITE.domain}/tentang-kami`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${DST_SITE.domain}/layanan`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${DST_SITE.domain}/blog`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${DST_SITE.domain}/track`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];

  const routeEntries: MetadataRoute.Sitemap = DST_ROUTES.map((r) => ({
    url: `${DST_SITE.domain}/rute/${r.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.9,
  }));

  const blogEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${DST_SITE.domain}/blog/${post.slug}`,
    lastModified: new Date(post.updated_at || post.published_at || post.created_at),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  return [...staticEntries, ...routeEntries, ...blogEntries];
}
