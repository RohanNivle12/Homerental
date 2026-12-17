import React from 'react';
import { Link } from 'react-router-dom';

export interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  surface?: 'light' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-9 sm:h-10',
  sm: 'h-11 sm:h-12',
  md: 'h-12 sm:h-14',
  lg: 'h-16 sm:h-20',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  surface = 'light',
  className = '',
}) => {
  return (
    <Link
      to="/"
      className={`inline-flex items-center shrink-0 focus:outline-none group ${
        surface === 'dark'
          ? 'bg-white/95 rounded-2xl px-3 py-1.5 shadow-md hover:bg-white transition'
          : 'rounded-xl transition hover:opacity-95'
      } ${className}`}
      aria-label="HomeFinder Homepage"
    >
      <img
        src="/images/homefinder-logo.png"
        alt="HomeFinder - Premium Property Rental Platform"
        className={`${SIZE_CLASSES[size]} w-auto max-w-full object-contain select-none`}
      />
    </Link>
  );
};
