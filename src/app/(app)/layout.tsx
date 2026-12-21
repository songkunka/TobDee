import { EnvStatusBanner } from '@/components/brand/EnvStatusBanner';
import { Suspense, type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ProfileShell } from '@/components/profile-ui/ProfileShell';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

async function UnifiedAppShell({ children }: { children: ReactNode }) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/dashboard');
  }

  const isBackOffice = hasAnyBackOfficeRole(ctx.roles);

  return (
    <ProfileShell
      displayName={ctx.displayName}
      userId={ctx.userId}
      isBackOffice={isBackOffice}
      dashboardStatus={<EnvStatusBanner compact />}
      status={<EnvStatusBanner />}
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
