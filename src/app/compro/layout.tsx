import React from 'react';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { DST_SITE } from '@/lib/compro-data';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(DST_SITE.domain),
  robots: {
    index: true,
    follow: true,
  },
};

export default function ComproLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className={plusJakarta.className}>{children}</div>;
}
