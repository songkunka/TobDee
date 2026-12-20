import type { ReactNode } from 'react';
import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';
import './workspace.css';

export function OnboardingShell({ children, rightAction }: {
  children: ReactNode; rightAction?: ReactNode;
}) {
  return (
    <div className="td-work">
      <header className="td-bar">
        <div className="td-width">
          <TobDeeWordmark />
          {rightAction}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">{children}</main>
    </div>
  );
}
