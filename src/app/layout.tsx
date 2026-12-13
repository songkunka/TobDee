import type { Metadata } from 'next';
import { Caveat, Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-noto-sans-thai',
  display: 'swap',
});

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-accent',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'fastwork | โชว์ให้โลกได้เห็นว่าคุณเจ๋งแค่ไหน',
  description:
    'แพลตฟอร์มเชื่อมต่อผู้เชี่ยวชาญและฟรีแลนซ์มืออาชีพ พร้อมระบบจัดการงานและพอร์ตโฟลิโอ',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${notoSansThai.variable} ${caveat.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
