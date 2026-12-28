import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';

const ADMIN_NAV = [{ href: '/admin', label: 'ศูนย์ปฏิบัติการและคิวงาน' }];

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
      workspaceLabel="ศูนย์ปฏิบัติการตอบดี"
      userId={ctx.userId}
      displayName={ctx.displayName}
      avatarUrl={ctx.avatarUrl}
      navItems={ADMIN_NAV}
    >
      {children}
    </WorkspaceShell>
  );
}
