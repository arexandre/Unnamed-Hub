import React from 'react';
import type { AvencaBottleStyle, AvencaBottleTone } from '@/core/sprint4/avenca';

export interface ProductBottleProps {
  style?: AvencaBottleStyle;
  tone?: AvencaBottleTone;
  size?: number;
  className?: string;
}

function resolveToneColor(tone: AvencaBottleTone): string {
  switch (tone) {
    case 'green':
      return 'var(--accent-green)';
    case 'red':
      return 'var(--accent-red)';
    case 'amber':
      return 'var(--brand-accent)';
    case 'cream':
      return 'var(--bg-subtle)';
    case 'ink':
      return 'var(--text-primary)';
    case 'cobalt':
    default:
      return 'var(--brand-primary)';
  }
}

/**
 * Lightweight inline SVG silhouettes for Avenca Bancada & Routine steps.
 * Strictly consumes CSS custom properties from tokens.scss (zero hardcoded hex).
 */
export function ProductBottle({
  style = 'dropper',
  tone = 'cobalt',
  size = 38,
  className = '',
}: ProductBottleProps) {
  const fill = resolveToneColor(tone);
  const stroke = 'var(--text-primary)';
  const labelFill = tone === 'cream' || tone === 'amber' ? 'var(--bg-surface)' : 'var(--bg-surface)';

  return (
    <svg
      viewBox="0 0 40 48"
      width={size}
      height={Math.round(size * 1.2)}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {style === 'pump' ? (
        <>
          <path d="M16 7h11v3h-5v5h-4v-5h-2V7Z" fill={stroke} />
          <rect x="13" y="15" width="14" height="5" rx="2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="9" y="20" width="22" height="24" rx="5" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="12" y="26" width="16" height="11" rx="2" fill={labelFill} opacity="0.92" />
          <line x1="15" y1="30" x2="25" y2="30" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="15" y1="33.5" x2="21.5" y2="33.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : style === 'tube' ? (
        <>
          <path d="M10 8h20l-2.5 29h-15L10 8Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="9" y1="8" x2="31" y2="8" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="14.5" y="37" width="11" height="7" rx="1.5" fill={stroke} />
          <rect x="14" y="16" width="12" height="13" rx="2" fill={labelFill} opacity="0.92" />
          <line x1="16.5" y1="20.5" x2="23.5" y2="20.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="16.5" y1="24.5" x2="21.5" y2="24.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : style === 'jar' ? (
        <>
          <rect x="8" y="15" width="24" height="6" rx="2.5" fill={stroke} />
          <rect x="7" y="21" width="26" height="22" rx="6" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="11.5" y="27" width="17" height="10" rx="2" fill={labelFill} opacity="0.92" />
          <line x1="15" y1="32" x2="25" y2="32" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : style === 'spray' ? (
        <>
          <rect x="16" y="6" width="8" height="7" rx="2" fill={stroke} />
          <circle cx="24" cy="9.5" r="1.4" fill={fill} />
          <rect x="14" y="13" width="12" height="4" rx="1.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="10" y="17" width="20" height="27" rx="6" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="13" y="25" width="14" height="11" rx="2" fill={labelFill} opacity="0.92" />
          <line x1="16" y1="29" x2="24" y2="29" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="16" y1="32.5" x2="21.5" y2="32.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <rect x="17" y="5" width="6" height="8" rx="3" fill={stroke} />
          <rect x="14" y="13" width="12" height="4" rx="1.5" fill={stroke} />
          <path d="M12 20c0-2 2-3 4-3h8c2 0 4 1 4 3v20a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20Z" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <rect x="14.5" y="25.5" width="11" height="11.5" rx="2" fill={labelFill} opacity="0.92" />
          <circle cx="20" cy="31.2" r="2.2" fill={stroke} />
        </>
      )}
    </svg>
  );
}
