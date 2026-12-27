'use client';

import React, { useActionState } from 'react';
import { logoutAction, type AuthActionState } from '@/features/auth/actions';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { NavLoadingDots } from '@/components/ui/NavLoadingDots';

const initialState: AuthActionState = {};

export function LogoutButton({
  showIcon = true,
  className,
  dotsVariant = 'rail',
}: {
  showIcon?: boolean;
  className?: string;
  dotsVariant?: 'rail' | 'inline' | 'dark';
}) {
  const [state, formAction, isPending] = useActionState(
    logoutAction,
    initialState,
  );

  return (
    <form action={formAction} className="td-logout-form">
      <button
        type="submit"
        disabled={isPending}
        aria-busy={isPending || undefined}
        className={className}
      >
        {showIcon && <Icon name="logout" />}
        <span>
          {isPending
            ? 'กำลังออกจากระบบ...'
            : state?.error
              ? 'ลองออกจากระบบอีกครั้ง'
              : 'ออกจากระบบ'}
        </span>
        {isPending && <NavLoadingDots variant={dotsVariant} />}
      </button>
      {state?.error && !isPending && (
        <p
          role="alert"
          className="mt-1.5 rounded-lg border border-[#f5c2c0] bg-[var(--status-error-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--status-error-text)]"
        >
          {state.error}
        </p>
      )}
    </form>
  );
}
