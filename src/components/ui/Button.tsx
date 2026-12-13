import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'outline' | 'ghost';
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const variantClass =
    variant === 'outline'
      ? 'btn-outline'
      : variant === 'ghost'
        ? 'btn-ghost'
        : 'btn-primary';

  return (
    <button className={`${variantClass} ${className}`} {...props}>
      {children}
    </button>
  );
}
