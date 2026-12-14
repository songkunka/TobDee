import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import {
  getAuthenticatedContext,
  hasAnyBackOfficeRole,
  hasRole,
} from '@/features/auth/service';
import { getProviderSummary } from '@/features/identity/adapter';

export const dynamic = 'force-dynamic';

const RESEARCHER_NAV: readonly NavItem[] = [
  { key: 'home', label: 'หน้าแรก', href: '/researcher/home' },
  { key: 'projects', label: 'โครงการวิจัย', href: '/researcher/projects' },
  { key: 'billing', label: 'การเงินโครงการ', href: '/researcher/billing' },
  { key: 'profile', label: 'โปรไฟล์ผู้วิจัย', href: '/researcher/profile' },
];

export default async function ResearcherLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/researcher/home');
  }

  if (!hasRole(ctx.roles, 'researcher')) {
    redirect('/choose-role');
  }

  const providers = getProviderSummary();
  const isDemoMode = providers.payment !== 'live';

  return (
    <ProfileShell
      roleLabel="นักวิจัย / ผู้สร้างแบบสอบถาม"
      navItems={RESEARCHER_NAV}
      displayName={ctx.displayName}
      isDemoMode={isDemoMode}
      isBackOffice={hasAnyBackOfficeRole(ctx.roles)}
    >
      {children}
    </ProfileShell>
  );
}
