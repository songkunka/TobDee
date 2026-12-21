import Image from 'next/image';

interface BrandLogoProps {
  variant?: 'lockup' | 'symbol' | 'stacked';
  inverted?: boolean;
  className?: string;
}

export function BrandLogo({ variant = 'lockup', inverted = false, className }: BrandLogoProps) {
  const symbol = variant === 'symbol';
  const stacked = variant === 'stacked';
  const asset = symbol ? 'symbol' : stacked ? 'stacked' : inverted ? 'reverse' : 'primary';

  return (
    <Image
      src={`/brand/td-${asset}.svg`}
      alt="ตอบดี (TobDee)"
      width={symbol ? 40 : stacked ? 135 : 126}
      height={symbol ? 40 : stacked ? 99 : 36}
      className={className ?? 'select-none'}
      unoptimized
    />
  );
}
