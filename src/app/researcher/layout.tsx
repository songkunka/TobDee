import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { getAuthenticatedContext, hasRole } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

const RESEARCHER_NAV = [{ href: '/researcher', label: 'ภาพรวมงานวิจัย' }];

export default async function ResearcherLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/researcher');
  }

  if (!hasRole(ctx.roles, 'researcher')) {
    redirect('/choose-role');
  }

  return (
    <WorkspaceShell
      workspaceLabel="นักวิจัย / ผู้สร้างแบบสอบถาม"
      displayName={ctx.displayName}
      navItems={RESEARCHER_NAV}
    >
      {children}
    </WorkspaceShell>
  );
}
