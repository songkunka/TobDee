'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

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

  return (
    <nav aria-label={`เมนู${workspaceLabel}`}>
      {items.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            aria-current={isActive ? 'page' : undefined}
            href={item.href}
            className={`td-nav-item ${isActive ? 'active' : ''}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
