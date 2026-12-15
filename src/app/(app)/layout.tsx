import { Suspense, type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';

export const dynamic = 'force-dynamic';

const UNIFIED_NAV: readonly NavItem[] = [
  { key: 'dashboard', label: 'หน้าแรก', mobileLabel: 'หน้าแรก', href: '/dashboard', mobilePrimary: true },
  { key: 'surveys', label: 'แบบสอบถาม', mobileLabel: 'แบบสอบถาม', href: '/surveys', mobilePrimary: true },
  { key: 'wallet', label: 'กระเป๋าเงิน & รางวัล', mobileLabel: 'กระเป๋าเงิน', href: '/wallet', mobilePrimary: true },
  { key: 'history', label: 'ประวัติการตอบ', mobileLabel: 'ประวัติ', href: '/history', mobilePrimary: true },
  { key: 'my-surveys', label: 'แบบสอบถามของฉัน', href: '/my-surveys' },
  { key: 'profile', label: 'โปรไฟล์', mobileLabel: 'โปรไฟล์', href: '/profile', mobilePrimary: true },
  {
    key: 'create-survey',
    label: '+ สร้างแบบสอบถาม',
    href: '/my-surveys/create',
    variant: 'cta',
  },
];

async function UnifiedAppShell({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/dashboard');
  }

  const kycConfig = getIdentityProviderStatus();
  const isDemoMode = kycConfig.provider !== 'thaid';
  const isBackOffice = hasAnyBackOfficeRole(ctx.roles);

  return (
    <ProfileShell
      roleLabel="บัญชี TobDee (One Account)"
      displayName={ctx.displayName}
      navItems={UNIFIED_NAV}
      isDemoMode={isDemoMode}
      isBackOffice={isBackOffice}
      mobileCta={{ label: '+ สร้างแบบสอบถาม', href: '/my-surveys/create' }}
    >
      {children}
    </ProfileShell>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--tb-background)] text-sm text-[var(--tb-text-secondary)]">
          กำลังโหลดพื้นที่ใช้งาน...
        </div>
      }
    >
      <UnifiedAppShell>{children}</UnifiedAppShell>
    </Suspense>
  );
}
