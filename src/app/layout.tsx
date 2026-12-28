import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Noto_Sans_Thai, Sarabun } from 'next/font/google';
import { THEME_INIT_SCRIPT } from '@/lib/theme';
import { NavigationProgress } from '@/components/ui/NavigationProgress';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#147a63' },
    { media: '(prefers-color-scheme: dark)', color: '#0d1524' },
  ],
};

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  variable: '--font-noto-sans-thai',
  display: 'swap',
});

const sarabun = Sarabun({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sarabun',
  display: 'swap',
});

const DEFAULT_SITE_URL = 'https://tobdee.netlify.app';

function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return new URL(DEFAULT_SITE_URL);
  try {
    return new URL(raw);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

const DEFAULT_DESCRIPTION =
  'แพลตฟอร์มแบบสอบถามออนไลน์ที่เชื่อมผู้ตอบแบบสอบถามและผู้วิจัยอย่างโปร่งใส ปลอดภัย และได้มาตรฐาน';

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: 'TobDee | แพลตฟอร์มแบบสอบถามออนไลน์',
    template: '%s | TobDee',
  },
  icons: {
    icon: [
      ...[16, 32, 48, 192].map((size) => ({
        url: `/brand/td-icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
      })),
      { url: '/icon.png?v=td-1', sizes: '512x512', type: 'image/png' },
      { url: '/brand/td-icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: { url: '/brand/td-icon-180.png', sizes: '180x180' },
  },
  description: DEFAULT_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    siteName: 'TobDee',
    title: 'TobDee | แพลตฟอร์มแบบสอบถามออนไลน์',
    description: DEFAULT_DESCRIPTION,
    url: '/',
    images: [
      {
        url: '/brand/tobdee-lockup.png',
        alt: 'ตอบดี (TobDee)',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TobDee | แพลตฟอร์มแบบสอบถามออนไลน์',
    description: DEFAULT_DESCRIPTION,
    images: ['/brand/tobdee-lockup.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${notoSansThai.variable} ${sarabun.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
