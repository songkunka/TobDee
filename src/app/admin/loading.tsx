import { BrandLogo } from '@/components/brand/BrandLogo';

export default function GlobalLoading() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-4 text-[var(--td-ink)]"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #ffffff 0%, var(--td-canvas) 52%, var(--td-tint) 100%)',
      }}
    >
      <div className="flex flex-col items-center gap-3">
        <div className="animate-pulse motion-reduce:animate-none">
          <BrandLogo variant="symbol" />
        </div>
        <p className="text-xs font-medium text-[var(--td-muted)]">กำลังโหลด...</p>
      </div>
    </div>
  );
}
