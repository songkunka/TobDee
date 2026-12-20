import { PolicyLinks } from '@/components/layout/PolicyLinks';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function PublicFooter() {
  return (
    <footer className="border-t border-[#e5e7eb] bg-white">
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-[#394f46]">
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
