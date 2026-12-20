import { Suspense, type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell, type NavItem } from '@/components/profile-ui/ProfileShell';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

const UNIFIED_NAV: readonly NavItem[] = [
  { key: 'home', label: 'หน้าแรก', href: '/dashboard' },
  { key: 'surveys', label: 'แบบสอบถาม', href: '/surveys' },
  { key: 'profile', label: 'โปรไฟล์', href: '/profile' },
  { key: 'history', label: 'ประวัติการตอบ', href: '/history' },
  { key: 'wallet', label: 'รางวัลทดลอง', href: '/wallet' },
  { key: 'kyc', label: 'การยืนยันตัวตน', href: '/kyc' },
  { key: 'privacy', label: 'ความเป็นส่วนตัว', href: '/privacy-settings' },
];

async function UnifiedAppShell({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/dashboard');
  }

  const isBackOffice = hasAnyBackOfficeRole(ctx.roles);

  return (
    <ProfileShell
      displayName={ctx.displayName}
      navItems={UNIFIED_NAV}
      isBackOffice={isBackOffice}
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
