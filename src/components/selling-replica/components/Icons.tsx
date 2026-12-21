import React from 'react';

export const StarIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 14,
  color = 'currentColor',
  className = 'fw-star',
}) => (
  <svg aria-hidden="true" className={className} height={size} style={{ color }} viewBox="0 0 24 24" width={size}>
    <path d="M12 2.6c.3 0 .58.18.7.46l2.42 5.4 5.87.62c.3.03.56.24.66.53.1.29.01.61-.21.82l-4.38 3.97 1.23 5.78c.06.3-.05.6-.3.78a.77.77 0 0 1-.84.04L12 18.06 6.85 21c-.27.15-.6.14-.84-.04a.77.77 0 0 1-.3-.78l1.23-5.78L2.56 10.4a.78.78 0 0 1-.21-.82c.1-.29.36-.5.66-.53l5.87-.62 2.42-5.4c.12-.28.4-.46.7-.46Z" />
  </svg>
);

export const ArrowRightIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg
    aria-hidden="true"
    fill="none"
    strokeWidth="1.8"
    style={{ color: 'currentColor', width: size, height: size }}
    viewBox="0 0 24 24"
  >
    <path d="M4 12H20M14 18L20 12L14 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowUpIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    aria-hidden="true"
    fill="none"
    strokeWidth="2"
    style={{ color: 'currentColor', width: size, height: size }}
    viewBox="0 0 24 24"
  >
    <path d="M12 19V5M6 11L12 5L18 11" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CloseIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg aria-hidden="true" fill="none" height={size} strokeWidth="1.5" style={{ color: 'currentColor' }} viewBox="0 0 24 24" width={size}>
    <path d="M7 7L17 17" stroke="currentColor" strokeLinecap="round" />
    <path d="M17 7L7 17" stroke="currentColor" strokeLinecap="round" />
  </svg>
);

export const DoubleChevronDownIcon: React.FC = () => (
  <svg aria-hidden="true" viewBox="0 0 20 20">
    <path d="m5.5 7.25 4.5 4.5 4.5-4.5" />
    <path d="m5.5 11.25 4.5 4.5 4.5-4.5" />
  </svg>
);
