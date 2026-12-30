import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ThemeToggleItem } from '@/components/theme/ThemeToggleItem';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { WorkspaceNav, type WorkspaceNavItem } from '@/components/layout/WorkspaceNav';
import { LogoutButton } from '@/components/auth/LogoutButton';

export type { WorkspaceNavItem };

interface WorkspaceShellProps {
  workspaceLabel: string;
  userId?: string | null;
  displayName: string;
  avatarUrl?: string | null;
  navItems: WorkspaceNavItem[];
  children: ReactNode;
}

export function WorkspaceShell({
  workspaceLabel,
  userId,
  displayName,
  avatarUrl,
  navItems,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="min-h-screen max-w-full overflow-x-clip bg-[var(--td-canvas)]">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--td-surface)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--td-ink)] focus:shadow-md focus:ring-2 focus:ring-[var(--td-emerald-ink)]"
      >
        ข้ามไปเนื้อหาหลัก
      </a>
      <header className="sticky top-0 z-30 flex min-h-[60px] items-center justify-between gap-3 border-b border-[var(--td-line)] bg-[var(--td-surface)] px-3 sm:h-[68px] sm:gap-4 sm:px-7">
        <Link
          href={navItems[0]?.href ?? '/admin'}
          className="inline-flex min-h-[44px] shrink-0 items-center"
        >
          <BrandLogo variant="symbol" className="h-8 w-8 object-contain sm:hidden" />
          <BrandLogo className="hidden h-10 w-auto sm:block" />
        </Link>

        <div className="flex min-w-0 shrink-0 items-center gap-2.5 sm:gap-4">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[var(--td-muted)] transition-colors hover:text-[var(--td-emerald)] sm:text-sm"
          >
            หน้าหลักผู้ใช้
          </Link>
          <span
            title={displayName}
            className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--td-tint-line)] bg-[var(--td-tint)]"
          >
            <UserAvatar
              seed={userId}
              name={displayName}
              src={avatarUrl}
              size={36}
              interactive
            />
          </span>
        </div>
      </header>

      <div className="td-workspace">
        <aside className="td-sidebar">
          <div className="px-2.5">
            <small className="block text-[11px] font-medium text-[var(--td-on-navy)]">พื้นที่ทำงาน</small>
            <b className="text-sm text-white">{workspaceLabel}</b>
          </div>

          <WorkspaceNav workspaceLabel={workspaceLabel} items={navItems} />

          <div className="td-sidebar-bottom mt-auto space-y-2 border-t border-[var(--td-line)] pt-4 text-[var(--td-on-navy)]">
            <ThemeToggleItem showDivider={false} />
            <LogoutButton
              showIcon={false}
              className="td-nav-item w-full text-left"
              dotsVariant="rail"
            />
          </div>
        </aside>

        <main id="workspace-main" tabIndex={-1} className="mx-auto w-full max-w-[1220px] min-w-0 px-3 py-5 sm:px-7 sm:py-7">
          {children}
          <footer className="mt-10 border-t border-[var(--td-line)] pt-4 text-xs text-[var(--td-muted)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>ตอบดี (TobDee) © 2026</span>
              <div className="td-workspace-mobile-only">
                <LogoutButton
                  showIcon={false}
                  className="inline-flex min-h-[44px] items-center font-semibold text-[var(--td-emerald)] underline"
                  dotsVariant="inline"
                />
              </div>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
