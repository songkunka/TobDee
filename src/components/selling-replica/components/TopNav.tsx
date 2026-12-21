import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function TopNav() {
  return (
    <header className="tb-header">
      <nav aria-label="เมนูหลัก" className="tb-container flex flex-wrap items-center justify-between gap-x-2">
        <a href="#top" className="tb-brand">
          <BrandLogo className="h-7 w-auto sm:h-9" /><span className="sr-only">หน้าแรก</span>
        </a>
        <div className="order-last flex w-full flex-wrap justify-between gap-x-2 border-t border-[var(--td-line)] mt-2 lg:order-none lg:mt-0 lg:w-auto lg:gap-8 lg:border-0">
          <a href="#showcase">วิธีเริ่มตอบ</a>
          <a href="#collect">วิธีเก็บข้อมูล</a>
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
