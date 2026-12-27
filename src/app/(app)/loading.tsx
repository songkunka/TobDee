import { DeeDee } from '@/components/brand/DeeDee';
import { SlowLoadNotice } from '@/components/ui/StateBlocks';

export default function AppLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="กำลังโหลดข้อมูล"
      className="space-y-6"
    >
      <span className="sr-only">กำลังโหลด...</span>

      {/* Top header / welcome card skeleton */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <DeeDee pose="read" placement="loading" />
          <div className="min-w-0 space-y-2">
            <div className="td-shimmer h-6 w-48 max-w-full rounded-lg bg-[var(--tb-surface-subtle)]" />
            <div className="td-shimmer h-3.5 w-72 max-w-full rounded bg-[var(--tb-surface-subtle)]" />
          </div>
        </div>
        <div className="td-shimmer h-9 w-36 shrink-0 rounded-xl bg-[var(--tb-surface-subtle)]" />
      </div>

      {/* 3-column summary cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="td-shimmer h-3.5 w-24 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-7 w-28 rounded-lg bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-3 w-5/6 rounded bg-[var(--tb-surface-subtle)]" />
        </div>
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="td-shimmer h-3.5 w-28 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-7 w-24 rounded-lg bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-3 w-4/5 rounded bg-[var(--tb-surface-subtle)]" />
        </div>
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="td-shimmer h-3.5 w-24 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-7 w-20 rounded-lg bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-3 w-3/4 rounded bg-[var(--tb-surface-subtle)]" />
        </div>
      </div>

      {/* 2-column content grid skeleton */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="td-shimmer h-3.5 w-32 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-5 w-3/4 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-3 w-full rounded bg-[var(--tb-surface-subtle)]" />
        </div>
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="td-shimmer h-3.5 w-28 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-5 w-2/3 rounded bg-[var(--tb-surface-subtle)]" />
          <div className="td-shimmer h-3 w-5/6 rounded bg-[var(--tb-surface-subtle)]" />
        </div>
      </div>

      {/* Content list block skeleton */}
      <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <div className="td-shimmer h-4 w-44 rounded bg-[var(--tb-surface-subtle)]" />
            <div className="td-shimmer h-3 w-60 max-w-full rounded bg-[var(--tb-surface-subtle)]" />
          </div>
          <div className="td-shimmer h-6 w-16 shrink-0 rounded-full bg-[var(--tb-surface-subtle)]" />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <div className="td-shimmer h-4 w-52 rounded bg-[var(--tb-surface-subtle)]" />
            <div className="td-shimmer h-3 w-48 max-w-full rounded bg-[var(--tb-surface-subtle)]" />
          </div>
          <div className="td-shimmer h-6 w-16 shrink-0 rounded-full bg-[var(--tb-surface-subtle)]" />
        </div>
      </div>

      <SlowLoadNotice useRouterRefresh />
    </div>
  );
}
