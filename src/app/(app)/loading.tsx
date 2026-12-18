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
          <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="space-y-2">
            <div className="h-6 w-48 animate-pulse rounded-lg bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
            <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          </div>
        </div>
        <div className="h-9 w-36 shrink-0 animate-pulse rounded-xl bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
      </div>

      {/* 3-column summary cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="h-3.5 w-24 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-7 w-24 animate-pulse rounded-lg bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
        <div className="space-y-2.5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="h-3.5 w-24 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-7 w-20 animate-pulse rounded-lg bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
      </div>

      {/* 2-column content grid skeleton */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="h-3.5 w-32 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-5 w-3/4 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-3 w-full animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
          <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-5 w-2/3 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
      </div>

      {/* Content list block skeleton */}
      <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <div className="h-4 w-44 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
            <div className="h-3 w-60 max-w-full animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          </div>
          <div className="h-6 w-16 shrink-0 animate-pulse rounded-full bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="space-y-2">
            <div className="h-4 w-52 animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
            <div className="h-3 w-48 max-w-full animate-pulse rounded bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
          </div>
          <div className="h-6 w-16 shrink-0 animate-pulse rounded-full bg-[var(--tb-surface-subtle)] motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}
