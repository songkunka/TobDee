import Image from 'next/image';

interface BrandLogoProps {
  variant?: 'lockup' | 'symbol' | 'stacked';
  inverted?: boolean;
  className?: string;
}

export function BrandLogo({
  variant = 'lockup',
  inverted = false,
  className,
}: BrandLogoProps) {
  const symbol = variant === 'symbol';
  const stacked = variant === 'stacked';

  // Auto-swap lockup and stacked wordmarks between light and dark via CSS with zero flash.
  if (!symbol && !inverted) {
    const cls = className ?? 'select-none';
    const lightSrc = stacked ? '/brand/td-stacked.svg' : '/brand/td-primary.svg';
    const darkSrc = stacked
      ? '/brand/td-stacked-reverse.svg'
      : '/brand/td-reverse.svg';
    const width = stacked ? 135 : 126;
    const height = stacked ? 99 : 36;
    return (
      <>
        <Image
          src={lightSrc}
          alt="ตอบดี (TobDee)"
          width={width}
          height={height}
          className={`${cls} td-logo-light`}
          unoptimized
        />
        <Image
          src={darkSrc}
          alt="ตอบดี (TobDee)"
          width={width}
          height={height}
          className={`${cls} td-logo-dark`}
          unoptimized
        />
      </>
    );
  }

  const asset = symbol
    ? 'symbol'
    : stacked
      ? 'stacked-reverse'
      : inverted
        ? 'reverse'
        : 'primary';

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
