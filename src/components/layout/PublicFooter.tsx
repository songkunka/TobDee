import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function PublicFooter() {
  return (
    <footer className="border-t border-[#e5e7eb] bg-white">
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-[#6b7280]">
        <Link href="/" className="inline-flex items-center">
          <BrandLogo variant="lockup" className="h-[36px] w-auto object-contain" />
        </Link>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/terms" className="font-semibold text-[#111827] hover:underline">
            ข้อกำหนดการใช้งาน
          </Link>
          <Link href="/privacy" className="font-semibold text-[#111827] hover:underline">
            ประกาศความเป็นส่วนตัว
          </Link>
          <span>© 2026 TobDee</span>
        </div>
      </div>
    </footer>
  );
}
