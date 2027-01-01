import React from 'react';

export interface BrandStarsProps {
  variant?: 'mark' | 'constellation';
  size?: number;
  className?: string;
}

const STAR_PATH_A =
  'M12.2 1.8 C13.2 5.4 14.4 7.1 18.2 6.8 C19.9 6.7 21 7.4 20.8 8.3 C20.6 9.3 17.7 11 15.8 12.8 C16.5 15.9 17.5 18.6 17.1 20.4 C16.7 21.8 15.3 21.4 13.8 19.9 C12.4 18.5 11.4 17.5 10.6 17.6 C9.4 17.8 8 19.3 6.3 20.6 C4.9 21.7 3.7 21.2 4.1 19.5 C4.5 17.5 5.7 14.9 6.2 12.7 C4.4 10.9 2.5 9.5 2.7 8.4 C2.9 7.3 4.3 6.9 6.3 7.1 C8.7 7.3 10.1 6.7 10.9 3.4 C11.2 2 11.7 1.1 12.2 1.8 Z';

const STAR_PATH_B =
  'M11.6 2.1 C12.6 5.9 13.8 7.5 17.6 6.7 C19.3 6.3 20.8 6.9 20.7 8.1 C20.6 9.2 17.9 11.1 16 12.9 C16.8 16.1 18.1 18.9 17.5 20.5 C16.9 21.9 15.4 21.3 13.9 19.6 C12.5 18 11.6 17.3 10.5 17.5 C9.2 17.7 7.9 19.4 6.2 20.9 C4.7 22.1 3.6 21.3 4.1 19.5 C4.7 17.3 6.1 14.8 6.5 12.5 C4.5 10.8 2.4 9.7 2.5 8.5 C2.6 7.4 4.1 6.9 6.1 7 C8.5 7.1 9.8 6.5 10.5 3.6 C10.8 2.2 11.2 1.4 11.6 2.1 Z';

/**
 * Hand-drawn organic star brand mark & constellation.
 * Always inherits `currentColor` so zero hex colors are hardcoded.
 */
export function BrandStars({ variant = 'mark', size = 22, className = '' }: BrandStarsProps) {
  if (variant === 'constellation') {
    return (
      <svg
        viewBox="0 0 132 32"
        width={132}
        height={32}
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <g transform="translate(2 8) rotate(-11 10 10) scale(0.84)">
          <path d={STAR_PATH_A} />
        </g>
        <g transform="translate(28 2) rotate(9 12 12) scale(1.02)">
          <path d={STAR_PATH_B} />
        </g>
        <g transform="translate(56 10) rotate(-6 9 9) scale(0.72)">
          <path d={STAR_PATH_A} />
        </g>
        <g transform="translate(80 1) rotate(13 12 12) scale(1.1)">
          <path d={STAR_PATH_B} />
        </g>
        <g transform="translate(108 7) rotate(-14 10 10) scale(0.88)">
          <path d={STAR_PATH_A} />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d={STAR_PATH_A} />
    </svg>
  );
}
