import type { ReactNode } from 'react';

type BadgeTone = 'peach' | 'blue' | 'success' | 'warning' | 'error';

const TONE_CLASSES: Record<BadgeTone, string> = {
  peach: 'bg-[var(--ci-peach-tint)] text-[var(--ci-orange-accessible)]',
  blue: 'bg-[var(--ci-blue-tint)] text-[var(--ci-navy)]',
  success: 'bg-[var(--status-success-bg)] text-[var(--status-success-text)]',
  warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
  error: 'bg-[var(--status-error-bg)] text-[var(--status-error-text)]',
};

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function StatusBadge({ tone = 'peach', children, className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold leading-snug ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
