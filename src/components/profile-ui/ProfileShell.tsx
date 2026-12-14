"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { StatusBadge } from "./StatusBadge";
import { logoutAction } from "@/features/auth/actions";

export interface NavItem {
  key: string;
  label: string;
  href?: string;
}

interface ProfileShellProps {
  roleLabel: string;
  navItems: readonly NavItem[];
  activeKey?: string;
  onSelectTab?: (key: string) => void;
  displayName?: string;
  isDemoMode?: boolean;
  isBackOffice?: boolean;
  switchHref?: string;
  children: React.ReactNode;
}

export function ProfileShell({
  roleLabel,
  navItems,
  activeKey,
  onSelectTab,
  displayName,
  isDemoMode = false,
  isBackOffice = false,
  switchHref = "/choose-role?switch=1",
  children,
}: ProfileShellProps) {
  const pathname = usePathname();
  const homeHref = navItems[0]?.href ?? "/choose-role?switch=1";

  const isItemActive = (item: NavItem) => {
    if (activeKey) return item.key === activeKey;
    if (!item.href) return false;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <div className="min-h-screen bg-[var(--tb-background)] text-[var(--tb-text-primary)]">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-3 md:hidden">
        <Link href={homeHref} className="text-base font-bold tracking-tight">
          ตอบดี <span className="font-medium text-[var(--tb-brand-accent)]">TobDee</span>
        </Link>
        <div className="flex items-center gap-2.5">
          {isDemoMode && <StatusBadge label="Sandbox" tone="warning" />}
          <Link
            href={switchHref}
            className="text-xs font-medium text-[var(--tb-text-secondary)] hover:text-[var(--tb-text-primary)]"
          >
            สลับบทบาท
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="text-xs font-medium text-[var(--tb-text-secondary)] hover:text-[var(--tb-text-primary)]"
            >
              ออก
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl">
        {/* Desktop left vertical navigation rail */}
        <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col justify-between border-r border-[var(--tb-border)] bg-[var(--tb-surface)] p-5 md:flex">
          <div className="space-y-6">
            <div>
              <Link href={homeHref} className="text-lg font-bold tracking-tight">
                ตอบดี <span className="font-medium text-[var(--tb-brand-accent)]">TobDee</span>
              </Link>
              <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">{roleLabel}</p>
              {displayName && (
                <p className="mt-0.5 truncate text-xs font-medium text-[var(--tb-text-primary)]">
                  {displayName}
                </p>
              )}
            </div>

            <nav className="space-y-1" aria-label="เมนูพื้นที่ใช้งาน">
              {navItems.map((item) => {
                const isActive = isItemActive(item);
                const cls = `flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                  isActive
                    ? "bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
                    : "text-[var(--tb-text-secondary)] hover:bg-[var(--tb-surface-subtle)] hover:text-[var(--tb-text-primary)]"
                }`;
                if (item.href) {
                  return (
                    <Link key={item.key} href={item.href} className={cls}>
                      {item.label}
                    </Link>
                  );
                }
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectTab?.(item.key)}
                    className={cls}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5 border-t border-[var(--tb-border)] pt-4">
            {isDemoMode && <StatusBadge label="Sandbox / Mock" tone="warning" />}
            <Link
              href={switchHref}
              className="block text-xs font-medium text-[var(--tb-text-secondary)] transition hover:text-[var(--tb-text-primary)]"
            >
              สลับบทบาท
            </Link>
            {isBackOffice && (
              <Link
                href="/admin"
                className="block text-xs font-medium text-[var(--tb-text-secondary)] transition hover:text-[var(--tb-text-primary)]"
              >
                ผู้ดูแลระบบ (Back Office)
              </Link>
            )}
            <form action={logoutAction}>
              <button
                type="submit"
                className="block w-full text-left text-xs font-medium text-[var(--tb-danger)] transition hover:opacity-80"
              >
                ออกจากระบบ
              </button>
            </form>
          </div>
        </aside>

        {/* Main content */}
        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex gap-1 overflow-x-auto border-t border-[var(--tb-border)] bg-[var(--tb-surface)] px-2 py-1.5 md:hidden"
        aria-label="เมนูพื้นที่ใช้งานมือถือ"
      >
        {navItems.map((item) => {
          const isActive = isItemActive(item);
          const cls = `shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
            isActive
              ? "bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
              : "text-[var(--tb-text-secondary)]"
          }`;
          if (item.href) {
            return (
              <Link key={item.key} href={item.href} className={cls}>
                {item.label}
              </Link>
            );
          }
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab?.(item.key)}
              className={cls}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
