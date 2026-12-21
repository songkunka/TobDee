import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

interface PublicNavProps {
  mode?: 'landing' | 'auth';
  logoHref?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function PublicNav({
  mode = 'landing',
  logoHref = '/',
  secondaryHref = '/',
  secondaryLabel = 'กลับหน้าแรก',
}: PublicNavProps) {
  if (mode === 'landing') {
    return (
      <header className="sticky top-3 z-40 px-4 pt-3">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center rounded-full border border-[var(--td-line)] bg-white/90 px-3 py-1.5 shadow-sm backdrop-blur-md transition hover:border-[#d1d5db] sm:px-4"
          >
            <BrandLogo variant="lockup" className="h-[30px] w-auto object-contain sm:h-[40px]" />
          </Link>

          <nav
            aria-label="เมนูหลัก"
            className="hidden items-center gap-7 rounded-full border border-[var(--td-line)] bg-white/90 px-6 py-2.5 text-sm font-medium text-[var(--td-muted)] shadow-sm backdrop-blur-md md:flex"
          >
            <a href="#showcase" className="transition hover:text-[var(--td-ink)]">
              ตัวอย่างระบบ
            </a>
            <a href="#features" className="transition hover:text-[var(--td-ink)]">
              จุดเด่น
            </a>
            <Link href="/terms" className="transition hover:text-[var(--td-ink)]">
              ข้อกำหนด
            </Link>
            <Link href="/privacy" className="transition hover:text-[var(--td-ink)]">
              ความเป็นส่วนตัว
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1 rounded-full border border-[var(--td-line)] bg-white/90 p-1 shadow-sm backdrop-blur-md sm:gap-2 sm:p-1.5">
            <Link
              href="/login"
              className="whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold text-[var(--td-ink)] transition hover:bg-[#f3f4f6] sm:px-4 sm:py-2 sm:text-sm"
            >
              เข้าสู่ระบบ
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--td-emerald)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--td-emerald-hover)] sm:px-5 sm:py-2 sm:text-sm"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--td-mint)]" aria-hidden="true" />
              เริ่มต้นใช้งาน
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-[var(--td-line)] bg-white">
      <div className="mx-auto flex min-h-[72px] max-w-[1160px] items-center justify-between gap-4 px-5 py-3">
        <Link href={logoHref} className="inline-flex shrink-0 items-center">
          <BrandLogo variant="lockup" className="h-[40px] w-auto object-contain sm:h-[46px]" />
        </Link>

        <Link href={secondaryHref} className="btn-pill-outline min-h-[40px] px-4 py-1.5 text-xs sm:text-sm">
          {secondaryLabel}
        </Link>
      </div>
    </header>
  );
}
