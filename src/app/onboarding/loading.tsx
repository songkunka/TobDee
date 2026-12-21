import { DeeDee } from '@/components/brand/DeeDee';
import { BrandLogo } from '@/components/brand/BrandLogo';

export default function OnboardingLoading() {
  return (
    <div className="min-h-screen bg-[var(--td-canvas)] text-[var(--td-ink)]">
      <header className="border-b border-[var(--td-line)] bg-white">
        <div className="mx-auto flex w-[min(73rem,94%)] items-center justify-between py-4">
          <BrandLogo />
          <div className="h-5 w-24 animate-pulse rounded bg-[var(--td-tint)] motion-reduce:animate-none" />
        </div>
      </header>

      <main className="mx-auto w-[min(47rem,92%)] py-8">
        <div className="animate-pulse space-y-5 motion-reduce:animate-none">
          <div className="relative space-y-2">
            <DeeDee pose="read" placement="intro" />
            <div className="h-7 w-72 rounded-lg bg-[var(--td-tint)]" />
            <div className="h-4 w-96 max-w-full rounded bg-[#e8f0ec]" />
          </div>

          <div className="rounded-2xl border border-[var(--td-line)] bg-white p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="h-12 rounded-xl bg-[var(--td-tint)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
            </div>
          </div>

          <div className="space-y-5 rounded-[20px] border border-[var(--td-line)] bg-white p-7">
            <div className="h-6 w-52 rounded bg-[var(--td-tint)]" />
            <div className="h-12 max-w-sm rounded-xl bg-[var(--td-canvas)]" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
              <div className="h-12 rounded-xl bg-[var(--td-canvas)]" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
