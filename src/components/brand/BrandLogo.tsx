import Image from 'next/image';

interface BrandLogoProps {
  variant?: 'lockup' | 'symbol' | 'mark';
  className?: string;
}

const ASSET_MAP = {
  lockup: {
    src: '/brand/tobdee-lockup.png',
    alt: 'ตอบดี TobDee',
    width: 246,
    height: 96,
  },
  symbol: {
    src: '/brand/tobdee-symbol.png',
    alt: 'โลโก้ตอบดี',
    width: 118,
    height: 140,
  },
  mark: {
    src: '/brand/tobdee-mark.png',
    alt: 'สัญลักษณ์ตอบดี',
    width: 110,
    height: 96,
  },
} as const;

export function BrandLogo({ variant = 'lockup', className = '' }: BrandLogoProps) {
  const asset = ASSET_MAP[variant];
  return (
    <Image
      src={asset.src}
      alt={asset.alt}
      width={asset.width}
      height={asset.height}
      priority
      className={className}
    />
  );
}
