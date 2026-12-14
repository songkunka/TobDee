import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { RoleOnboardingSelector } from '@/components/auth/RoleOnboardingSelector';
import {
  getAuthenticatedContext,
  hasAnyBackOfficeRole,
  resolvePostAuthRoute,
} from '@/features/auth/service';
import ChooseRoleLoading from './loading';

export const dynamic = 'force-dynamic';

interface ChooseRolePageProps {
  searchParams: Promise<{ switch?: string; next?: string }>;
}

async function ChooseRoleContent({ searchParams }: ChooseRolePageProps) {
  const params = await searchParams;
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/choose-role');
  }

  const isSwitchMode = params.switch === '1';
  const hasSelfServiceRole =
    ctx.roles.includes('respondent') || ctx.roles.includes('researcher');

  // If returning user already has a role and did not explicitly ask to switch,
  // send them straight to their resolved destination (onboarding or workspace).
  if (!isSwitchMode && hasSelfServiceRole) {
    const destination = await resolvePostAuthRoute(ctx.userId, params.next, ctx.roles);
    if (destination !== '/choose-role') {
      redirect(destination);
    }
  }

  const isBackOffice = hasAnyBackOfficeRole(ctx.roles);

  return (
    <RoleOnboardingSelector
      existingRoles={ctx.roles}
      isBackOffice={isBackOffice}
      isSwitchMode={isSwitchMode}
    />
  );
}

export default function ChooseRolePage({ searchParams }: ChooseRolePageProps) {
  return (
    <Suspense fallback={<ChooseRoleLoading />}>
      <ChooseRoleContent searchParams={searchParams} />
    </Suspense>
  );
}
