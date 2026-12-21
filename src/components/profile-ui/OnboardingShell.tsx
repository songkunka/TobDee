import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import './workspace.css';

export function OnboardingShell({
  children,
  rightAction,
}: {
  children: ReactNode;
  rightAction?: ReactNode;
}) {
  return (
    <div className="td-work ob-shell">
      <header className="td-bar">
        <div className="td-width">
          <BrandLogo />
          {rightAction}
        </div>
      </header>
      <main className="ob-main">{children}</main>
    </div>
  );
}
