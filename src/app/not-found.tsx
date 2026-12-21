import Link from 'next/link';
import { DeeDee } from '@/components/brand/DeeDee';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 py-10 text-center">
      <DeeDee pose="map" placement="lost" />
      <h1 className="text-2xl font-bold text-[var(--td-forest)]">404 · ไม่พบหน้านี้</h1>
      <p>ลิงก์อาจเปลี่ยนไป หรือหน้าที่คุณกำลังหาไม่มีอยู่แล้ว</p>
      <Link href="/" className="rounded-full bg-[var(--td-forest)] px-6 py-3 font-semibold text-white">
        กลับหน้าแรก
      </Link>
    </main>
  );
}
