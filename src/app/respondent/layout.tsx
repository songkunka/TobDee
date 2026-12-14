import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import {
  getAuthenticatedContext,
  hasAnyBackOfficeRole,
  hasRole,
} from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';

export const dynamic = 'force-dynamic';

const RESPONDENT_NAV: readonly NavItem[] = [
  { key: 'home', label: 'หน้าแรก', href: '/respondent/home' },
  { key: 'surveys', label: 'แบบสอบถาม', href: '/respondent/surveys' },
  { key: 'kyc', label: 'ยืนยันตัวตน (KYC)', href: '/respondent/kyc' },
  { key: 'wallet', label: 'กระเป๋าเงิน & ถอนเงิน', href: '/respondent/wallet' },
  { key: 'profile', label: 'โปรไฟล์การจับคู่', href: '/respondent/profile' },
  { key: 'privacy', label: 'ความเป็นส่วนตัว & PDPA', href: '/respondent/privacy' },
];

export default async function RespondentLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/respondent/home');
  }

  if (!hasRole(ctx.roles, 'respondent')) {
    redirect('/choose-role');
  }

  const kycConfig = getIdentityProviderStatus();
  const isDemoMode = kycConfig.provider !== 'thaid';

  return (
    <ProfileShell
      roleLabel="ผู้ตอบแบบสอบถาม (ส่วนตัว)"
      navItems={RESPONDENT_NAV}
      displayName={ctx.displayName}
      isDemoMode={isDemoMode}
      isBackOffice={hasAnyBackOfficeRole(ctx.roles)}
    >
      {children}
    </ProfileShell>
  );
}
