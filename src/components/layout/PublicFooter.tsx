import { DeeDee } from '@/components/brand/DeeDee';
import { PolicyLinks } from '@/components/layout/PolicyLinks';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function PublicFooter() {
  return (
    <footer className="relative border-t border-[var(--td-line)] bg-white">
      <DeeDee pose="side" placement="footer" />
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-[var(--td-ink)]">
        <Link href="/" className="inline-flex items-center">
          <BrandLogo variant="lockup" className="h-[36px] w-auto object-contain" />
        </Link>
        <div className="flex flex-wrap items-center gap-5">
          <PolicyLinks />
          <span>© 2026 TobDee</span>
        </div>
      </div>
    </footer>
  );
}
