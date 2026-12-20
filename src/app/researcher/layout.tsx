import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import {
  getAuthenticatedContext,
  hasAnyBackOfficeRole,
  hasRole,
} from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'ผู้เก็บข้อมูล | ตอบดี (TobDee)' };

const RESEARCHER_NAV: readonly NavItem[] = [
  { key: 'home', label: 'หน้าแรก', href: '/researcher/home' },
  { key: 'projects', label: 'แบบสอบถามของฉัน', short: 'โครงการ', href: '/researcher/projects' },
  { key: 'profile', label: 'โปรไฟล์', href: '/researcher/profile' },
  { key: 'wallet', label: 'งบประมาณทดลอง', href: '/researcher/billing' },
];

export default async function ResearcherLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/researcher/home');
  }

  if (!hasRole(ctx.roles, 'researcher')) {
    redirect('/choose-role');
  }

  return (
    <ProfileShell
      role="researcher"
      navItems={RESEARCHER_NAV}
      displayName={ctx.displayName}
      isBackOffice={hasAnyBackOfficeRole(ctx.roles)}
    >
      {children}
    </ProfileShell>
  );
}
