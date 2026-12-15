import type { MetadataRoute } from 'next';
import { DST_SITE } from '@/lib/compro-data';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/blog', '/rute', '/track'],
        disallow: [
          '/admin',
          '/cms',
          '/shipments',
          '/manifests',
          '/invoices',
          '/members',
          '/pro',
          '/settings',
          '/account',
          '/login',
          '/setup',
          '/api',
        ],
      },
    ],
    sitemap: `${DST_SITE.domain}/sitemap.xml`,
  };
}
