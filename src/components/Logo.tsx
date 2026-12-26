interface LogoProps {
  variant?: 'dark' | 'light';
  showMark?: boolean;
  className?: string;
}

export function BizmasterLogo({
  variant = 'dark',
  showMark = true,
  className = '',
}: LogoProps) {
  const isLight = variant === 'light';
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      {showMark && (
        <svg
          width="28"
          height="28"
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            width="32"
            height="32"
            rx="8"
            fill={isLight ? '#059669' : '#0B1F3A'}
          />
          <path
            d="M8.5 21.5V15.5H12.2V21.5H8.5ZM14.1 21.5V11.5H17.8V21.5H14.1ZM19.7 21.5V8.5H23.5V21.5H19.7Z"
            fill={isLight ? '#FFFFFF' : '#10B981'}
          />
          <rect
            x="8.5"
            y="23.2"
            width="15"
            height="1.8"
            rx="0.9"
            fill="#FFFFFF"
            fillOpacity={isLight ? '0.9' : '0.85'}
          />
        </svg>
      )}
      <span
        className={`font-display text-[17px] font-bold tracking-tight ${
          isLight ? 'text-white' : 'text-[#0B1F3A]'
        }`}
      >
        BIZMASTER TZ
      </span>
    </span>
  );
}
