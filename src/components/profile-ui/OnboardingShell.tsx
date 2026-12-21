import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import './workspace.css';

export function OnboardingShell({ children, rightAction }: {
  children: ReactNode; rightAction?: ReactNode;
}) {
  return (
    <div className="td-work">
      <header className="td-bar">
        <div className="td-width">
          <BrandLogo />
          {rightAction}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">{children}</main>
    </div>
  );
}
