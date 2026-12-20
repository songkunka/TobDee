import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import {
  getAuthenticatedContext,
  hasAnyBackOfficeRole,
  hasRole,
} from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'ผู้ตอบแบบสอบถาม | ตอบดี (TobDee)' };

const RESPONDENT_NAV: readonly NavItem[] = [
  { key: 'home', label: 'หน้าแรก', href: '/respondent/home' },
  { key: 'surveys', label: 'แบบสอบถาม', href: '/respondent/surveys' },
  { key: 'profile', label: 'โปรไฟล์', href: '/respondent/profile' },
  { key: 'kyc', label: 'อายุและการยืนยันตัวตน', href: '/respondent/kyc' },
  { key: 'wallet', label: 'รางวัลทดลอง', href: '/respondent/wallet' },
  { key: 'privacy', label: 'ความเป็นส่วนตัว', href: '/respondent/privacy' },
];

export default async function RespondentLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/respondent/home');
  }

  if (!hasRole(ctx.roles, 'respondent')) {
    redirect('/choose-role');
  }

  return (
    <ProfileShell
      role="respondent"
      navItems={RESPONDENT_NAV}
      displayName={ctx.displayName}
      isBackOffice={hasAnyBackOfficeRole(ctx.roles)}
    >
      {children}
    </ProfileShell>
  );
}
