interface FastworkLogoProps {
  className?: string;
  inverted?: boolean;
}

export function FastworkLogo({ className = '', inverted = false }: FastworkLogoProps) {
  const color = inverted ? '#ffffff' : '#2b303a';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M14 4.5c2.2 0 4 1.8 4 4 0 2.5-2.2 5.4-4 7.7-1.8-2.3-4-5.2-4-7.7 0-2.2 1.8-4 4-4Z"
          stroke={color}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M6.2 19.6c-1.1-1.9-.4-4.3 1.5-5.4 2.2-1.2 5.8-.7 8.7.2-1.1 2.7-2.6 6-4.8 7.2-1.9 1.1-4.3.4-5.4-1.5Z"
          stroke={color}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M21.8 19.6c-1.1 1.9-3.5 2.6-5.4 1.5-2.2-1.2-3.7-4.5-4.8-7.2 2.9-.9 6.5-1.4 8.7-.2 1.9 1.1 2.6 3.5 1.5 5.4Z"
          stroke={color}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="text-[18px] font-bold tracking-tight"
        style={{ color }}
      >
        fastwork
      </span>
    </span>
  );
}
