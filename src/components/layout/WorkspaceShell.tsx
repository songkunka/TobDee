import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { WorkspaceNav, type WorkspaceNavItem } from '@/components/layout/WorkspaceNav';
import { logoutAction } from '@/features/auth/actions';

export type { WorkspaceNavItem };

interface WorkspaceShellProps {
  workspaceLabel: string;
  displayName: string;
  navItems: WorkspaceNavItem[];
  children: ReactNode;
}

function getInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'TD';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function WorkspaceShell({
  workspaceLabel,
  displayName,
  navItems,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="min-h-screen bg-[var(--ci-cream)]">
      <header className="flex h-[72px] items-center justify-between gap-4 border-b border-[var(--ci-line)] bg-white px-4 sm:px-7">
        <Link
          href={navItems[0]?.href ?? '/admin'}
          className="inline-flex shrink-0 items-center"
        >
          <BrandLogo variant="symbol" className="h-10 w-10 object-contain sm:hidden" />
          <BrandLogo className="hidden h-12 w-auto sm:block" />
        </Link>

        <div className="flex items-center gap-3 sm:gap-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ci-muted)] hover:text-[var(--ci-orange-accessible)] sm:text-sm"
          >
            หน้าหลักผู้ใช้
            <span aria-hidden="true">→</span>
          </Link>
          <span
            title={displayName}
            className="grid h-9 w-9 place-items-center rounded-full bg-[var(--ci-peach-tint)] text-xs font-bold text-[var(--ci-orange-accessible)]"
          >
            {getInitials(displayName)}
          </span>
        </div>
      </header>

      <div className="td-workspace">
        <aside className="td-sidebar">
          <div className="px-2.5">
            <small className="block text-[11px] text-[var(--ci-muted)]">พื้นที่ทำงาน</small>
            <b className="text-sm text-[var(--ci-ink)]">{workspaceLabel}</b>
          </div>

          <WorkspaceNav workspaceLabel={workspaceLabel} items={navItems} />

          <div className="td-sidebar-bottom mt-auto space-y-3 border-t border-[var(--ci-line)] pt-4">
            <form action={logoutAction}>
              <button type="submit" className="td-nav-item w-full text-left">
                ออกจากระบบ
              </button>
            </form>
          </div>
        </aside>

        <main className="mx-auto w-full max-w-[1210px] min-w-0 px-4 py-6 sm:px-8 sm:py-8">
          {children}
          <footer className="mt-10 border-t border-[var(--ci-line)] pt-4 text-xs text-[var(--ci-muted)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>ตอบดี (TobDee) © 2026</span>
              <form action={logoutAction} className="sm:hidden">
                <button
                  type="submit"
                  className="font-semibold text-[var(--ci-orange-accessible)] underline"
                >
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
