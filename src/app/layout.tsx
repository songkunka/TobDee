import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#147a63',
};

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-noto-sans-thai',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'TobDee | แพลตฟอร์มแบบสอบถามออนไลน์',
    template: '%s | TobDee',
  },
  icons: {
    icon: [
      ...[16, 32, 48, 192].map(size => ({
        url: `/brand/td-icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
      })),
      { url: '/icon.png?v=td-1', sizes: '512x512', type: 'image/png' },
      { url: '/brand/td-icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: { url: '/brand/td-icon-180.png', sizes: '180x180' },
  },
  description: 'แพลตฟอร์มแบบสอบถามออนไลน์ที่เชื่อมผู้ตอบแบบสอบถามและผู้วิจัยอย่างโปร่งใส ปลอดภัย และได้มาตรฐาน',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={notoSansThai.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
