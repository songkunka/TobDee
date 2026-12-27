import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/ui/StateBlocks';

const paths = {
  search: 'M16 16L21 21M18 10.5A7.5 7.5 0 1 1 3 10.5A7.5 7.5 0 1 1 18 10.5',
  sort: 'M8 20V4L4 8M16 4V20L20 16',
  chevron: 'M5 9l7 7 7-7',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
  surveys: 'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  projects: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM8 13h8',
  kyc: 'M2 5h20v14H2zM6 10h3m-3 4h4m4-2 2 2 3-4',
  wallet: 'M20 8V4H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6m18 6h-6v4h6',
  privacy: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM9 12l2 2 4-5',
  switch: 'M3 8h17l-4-4M21 16H4l4 4',
  logout: 'M10 4H4v16h6m-1-8h12l-4-4m4 4-4 4',
  more: 'M4 6h16M4 12h16M4 18h16',
  create: 'M13 5H4v15h15v-9M10 14l1-4 8-8 3 3-8 8Z',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v6l4 2',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  analytics: 'M4 20h16M7 16v-5m5 5V7m5 9v-8',
  responses: 'M4 5h16v14H4zM4 13h4l2 2h4l2-2h4',
  settings: 'M4 7h16M4 17h16M9 4v6M15 14v6',
  overview: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  duplicate: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  section: 'M4 5h16v5H4zM4 14h16v5H4z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  download: 'M12 4v12m0 0-4-4m4 4 4-4M4 20h16',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  plus: 'M12 5v14M5 12h14',
  info: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 11v5m0-8h.01',
  alert: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18ZM12 8v5m0 3h.01',
  refresh: 'M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6',
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 21 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function Loading() {
  return <LoadingSkeleton label="กำลังโหลดข้อมูล" variant="list" rows={3} useRouterRefresh />;
}

export function LoadError({ label }: { label: string }) {
  return (
    <ErrorState
      title={`โหลด${label}ไม่สำเร็จ`}
      description="กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
      useRouterRefresh
    />
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <EmptyState
      variant="no-data"
      icon={<Icon name={icon} size={28} />}
      title={title}
      description={children}
    />
  );
}

export function TaskLink({ icon, href, title, children }: {
  icon: IconName; href: string; title: string; children: ReactNode;
}) {
  return (
    <Link className="td-task" href={href}>
      <Icon name={icon} />
      <span className="flex-1"><strong className="block">{title}</strong>
        <span className="td-muted">{children}</span>
      </span>
      <Icon name="arrow" />
    </Link>
  );
}
