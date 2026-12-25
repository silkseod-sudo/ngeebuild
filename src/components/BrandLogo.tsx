interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, { box: string; text: string }> = {
  sm: { box: 'w-7 h-7', text: 'text-base sm:text-lg' },
  md: { box: 'w-8 h-8', text: 'text-lg sm:text-xl' },
  lg: { box: 'w-10 h-10', text: 'text-xl sm:text-2xl' },
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const { box, text } = SIZE_CLASSES[size];

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${box} shrink-0 drop-shadow-[0_0_8px_rgba(49,120,198,0.28)] dark:drop-shadow-[0_0_10px_rgba(0,229,255,0.42)]`}
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          className="fill-[#0b1220] dark:fill-[#070b12] stroke-[#3178c6] dark:stroke-[#00e5ff]"
          strokeWidth="2"
        />
        <path
          d="M11 28V12L21 25.5V12"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M25.5 16L30 20L25.5 24"
          className="stroke-[#38bdf8] dark:stroke-[#00e5ff]"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="29.5"
          cy="11.5"
          r="2"
          className="fill-[#00e5a3]"
        />
      </svg>
      {showWordmark && (
        <span
          className={`${text} font-bold font-mono tracking-tight text-[#0f172a] dark:text-white leading-none`}
        >
          Ngee<span className="text-[#3178c6] dark:text-[#00e5ff]">Vibe</span>
        </span>
      )}
    </span>
  );
}
