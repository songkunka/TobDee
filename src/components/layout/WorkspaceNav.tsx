'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isTrackableNavigationLink } from '@/components/ui/navigation-utils';
import { NavLoadingDots } from '@/components/ui/NavLoadingDots';

export interface WorkspaceNavItem {
  href: string;
  label: string;
}

interface WorkspaceNavProps {
  workspaceLabel: string;
  items: WorkspaceNavItem[];
}

export function WorkspaceNav({ workspaceLabel, items }: WorkspaceNavProps) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = window.setTimeout(() => setPendingHref(null), 9000);
    return () => window.clearTimeout(timer);
  }, [pendingHref]);

  return (
    <nav aria-label={`เมนู${workspaceLabel}`}>
      {items.map((item) => {
        const isActive = pathname === item.href;
        const isPending = pendingHref === item.href;
        return (
          <Link
            key={item.href}
            aria-current={isActive ? 'page' : undefined}
            aria-busy={isPending || undefined}
            data-pending={isPending ? 'true' : undefined}
            data-nav-label={item.label}
            href={item.href}
            className={`td-nav-item ${isActive ? 'active' : ''}`}
            onClick={(e) => {
              if (
                isTrackableNavigationLink(
                  {
                    href: item.href,
                    defaultPrevented: e.defaultPrevented,
                    button: e.button,
                    metaKey: e.metaKey,
                    ctrlKey: e.ctrlKey,
                    shiftKey: e.shiftKey,
                    altKey: e.altKey,
                  },
                  window.location.href,
                )
              ) {
                if (pendingHref === item.href) {
                  e.preventDefault();
                  return;
                }
                setPendingHref(item.href);
              }
            }}
          >
            <span>{item.label}</span>
            {isPending && <NavLoadingDots variant="rail" />}
          </Link>
        );
      })}
    </nav>
  );
}
