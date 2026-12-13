import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/layout/WorkspaceShell';
import { getAuthenticatedContext, hasRole } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

const RESPONDENT_NAV = [
  { href: '/respondent', label: 'ภาพรวม' },
  { href: '/respondent/profile', label: 'โปรไฟล์และการยืนยันตัวตน' },
];

export default async function RespondentLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/respondent');
  }

  if (!hasRole(ctx.roles, 'respondent')) {
    redirect('/choose-role');
  }

  return (
    <WorkspaceShell
      workspaceLabel="ผู้ตอบแบบสอบถาม"
      displayName={ctx.displayName}
      navItems={RESPONDENT_NAV}
    >
      {children}
    </WorkspaceShell>
  );
}
