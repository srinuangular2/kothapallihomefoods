import React, { useState } from 'react';
import { Utensils } from 'lucide-react';

export const VegMark: React.FC<{ size?: 'sm' | 'md'; showLabel?: boolean }> = ({
  size = 'sm',
  showLabel = false,
}) => {
  const box = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const dot = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" title="100% Vegetarian">
      <span
        className={`${box} inline-flex items-center justify-center rounded-[2px] border border-[#15803D] bg-[#FFFBF5]`}
        aria-hidden="true"
      >
        <span className={`${dot} rounded-full bg-[#15803D]`} />
      </span>
      {showLabel && (
        <span className="text-xs font-medium text-[#15803D] whitespace-nowrap">
          100% Veg
        </span>
      )}
    </span>
  );
};

interface FoodImageProps {
  src: string;
  alt: string;
  className?: string;
}

export const FoodImage: React.FC<FoodImageProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#F7EFE2] to-[#EFE0C9] text-[#6B5344] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Utensils className="h-7 w-7 opacity-50" />
        <span className="px-3 text-center text-xs font-medium line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
