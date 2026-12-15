import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  showMonogram?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  showMonogram = true,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      {showMonogram && (
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center rounded-lg border border-[#c8ff00]/35 bg-[#0c0c0c] font-display leading-none text-[#c8ff00] ${
            compact ? 'h-7 w-7 text-sm' : 'h-8 w-8 text-base'
          }`}
        >
          AB
        </span>
      )}
      <span
        className={`font-display tracking-wide text-[#c8ff00] uppercase ${
          compact ? 'text-2xl' : 'text-3xl'
        }`}
      >
        AURABEAT
      </span>
    </span>
  );
};
