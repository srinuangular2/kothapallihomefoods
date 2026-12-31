import React from 'react';

export const BRAND_LOGO_SRC =
  '/src/assets/images/sk_royal_maroon_crest_1798632463991.jpg';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'dark' | 'light';
  showWordmark?: boolean;
  showSubtitle?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'dark',
  showWordmark = true,
  showSubtitle = false,
  className = '',
}) => {
  const iconDim =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-16 w-16'
      : 'h-11 w-11';

  const titleClass =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
      ? 'text-2xl'
      : 'text-xl';

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      <span
        className={`${iconDim} relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#5B0E14] ring-1 ${
          variant === 'light'
            ? 'ring-[#E5B95C]/65 shadow-md shadow-black/25'
            : 'ring-[#C9922A]/50 shadow-sm'
        }`}
      >
        <img
          src={BRAND_LOGO_SRC}
          alt="Sri Kothapalli Sweets royal SK crest"
          referrerPolicy="no-referrer"
          className="h-[132%] w-[132%] max-w-none object-cover"
        />
      </span>

      {showWordmark && (
        <span className="flex flex-col leading-none text-left">
          <span
            className={`font-display ${titleClass} font-bold tracking-tight whitespace-nowrap ${
              variant === 'light' ? 'text-[#FFFBF5]' : 'text-[#291B12]'
            }`}
          >
            Sri Kothapalli
          </span>
          {showSubtitle && (
            <span
              className={`mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase whitespace-nowrap ${
                variant === 'light' ? 'text-[#E5B95C]' : 'text-[#7F1D1D]'
              }`}
            >
              Sweets · Bakery · Juice Bar
            </span>
          )}
        </span>
      )}
    </span>
  );
};
