import type { Metadata } from 'next';
import { Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-noto-sans-thai',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ตอบดี (TobDee) | แบบสอบถามและการเก็บข้อมูล',
  icons: {
    icon: [
      ...[16, 32, 48, 192].map(size => ({
        url: `/brand/tobdee-green-${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
      })),
      { url: '/icon.png?v=green-1', sizes: '512x512', type: 'image/png' },
      { url: '/brand/tobdee-green.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: { url: '/brand/tobdee-green-180.png', sizes: '180x180' },
  },
  description: 'ตอบดีเชื่อมคนที่อยากตอบแบบสอบถามกับคนที่อยากเก็บข้อมูล',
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
