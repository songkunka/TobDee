import Link from 'next/link';
import { TobDeeWordmark } from './Icons';

export function TopNav() {
  return (
    <header className="tb-header">
      <nav aria-label="เมนูหลัก" className="tb-container flex items-center justify-between gap-2">
        <a href="#top" aria-label="หน้าแรก ตอบดี TobDee">
          <TobDeeWordmark />
        </a>
        <div className="hidden gap-8 lg:flex">
          <a href="#showcase">วิธีเริ่มตอบ</a>
          <a href="#collect">สำหรับคนเก็บข้อมูล</a>
          <a href="#faq">คำถามที่พบบ่อย</a>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-x-3 sm:gap-x-6">
          <Link href="/login">เข้าสู่ระบบ</Link>
          <Link className="tb-action" href="/register">สมัครสมาชิก</Link>
        </div>
      </nav>
    </header>
  );
}
