import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

const ADMIN_NAV = [{ href: '/admin', label: 'ภาพรวม Back Office' }];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/admin');
  }

  if (!hasAnyBackOfficeRole(ctx.roles)) {
    redirect('/choose-role');
  }

  return (
    <WorkspaceShell
      workspaceLabel="ผู้ดูแลระบบและตรวจสอบ"
      displayName={ctx.displayName}
      navItems={ADMIN_NAV}
    >
      {children}
    </WorkspaceShell>
  );
}
