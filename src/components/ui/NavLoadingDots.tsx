'use client';

export type NavLoadingDotsVariant = 'rail' | 'inline' | 'dark' | 'pill';

interface NavLoadingDotsProps {
  variant?: NavLoadingDotsVariant;
  className?: string;
}

/**
 * Lightweight 3-dot wave motion indicator (pure CSS GPU transform/opacity).
 * Replaces plain static-looking border circles on menus, tabs, and loading pills.
 */
export function NavLoadingDots({
  variant = 'rail',
  className = '',
}: NavLoadingDotsProps) {
  return (
    <span
      className={`td-nav-dots td-nav-dots-${variant}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <span className="td-nav-dot" />
      <span className="td-nav-dot" />
      <span className="td-nav-dot" />
    </span>
  );
}
