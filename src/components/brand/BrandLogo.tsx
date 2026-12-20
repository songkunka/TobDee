import { TobDeeMark, TobDeeWordmark } from '@/components/selling-replica/components/Icons';

interface BrandLogoProps {
  variant?: 'lockup' | 'symbol' | 'mark';
  className?: string;
}

export function BrandLogo({ variant = 'lockup', className = '' }: BrandLogoProps) {
  if (variant === 'lockup') return <TobDeeWordmark className={className} />;
  return (
    <span role="img" aria-label="ตอบดี">
      <TobDeeMark className={className} />
    </span>
  );
}
