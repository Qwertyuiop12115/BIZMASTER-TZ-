interface LogoProps {
  variant?: 'dark' | 'light';
  showMark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BizmasterLogo({
  variant = 'dark',
  showMark = true,
  size = 'md',
  className = '',
}: LogoProps) {
  const isLight = variant === 'light';
  const imgSize =
    size === 'lg' ? 'h-11 w-11' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize =
    size === 'lg' ? 'text-[20px]' : size === 'sm' ? 'text-[15px]' : 'text-[17px]';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      {showMark && (
        <img
          src="/pwa-192x192.png"
          alt="BIZMASTER TZ"
          className={`${imgSize} shrink-0 rounded-xl object-cover shadow-sm ring-1 ${
            isLight ? 'ring-[#84CC16]/35' : 'ring-[#051328]/15'
          }`}
        />
      )}
      <span className={`font-display ${textSize} font-extrabold tracking-tight`}>
        <span className={isLight ? 'text-white' : 'text-[#051328]'}>BIZ</span>
        <span className={isLight ? 'text-[#84CC16]' : 'text-[#4D7C0F]'}>MASTER</span>
        <span className={`ml-1 font-bold ${isLight ? 'text-white/90' : 'text-[#051328]'}`}>
          TZ
        </span>
      </span>
    </span>
  );
}
