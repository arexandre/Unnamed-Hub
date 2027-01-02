'use client';

import React, { useId } from 'react';
import { computeBottleFillRatio } from '@/core/avenca/clinicalEngine';
import type { AvencaBottleStyle, AvencaBottleTone } from '@/core/sprint4/avenca';

export interface ProductBottleProps {
  style?: AvencaBottleStyle;
  tone?: AvencaBottleTone;
  accentColor?: string | null;
  volume?: string;
  usageCount?: number;
  fillRatio?: number;
  scale?: 'sm' | 'md' | 'lg';
  size?: number;
  label?: string;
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

function resolvePixelWidth(scale?: 'sm' | 'md' | 'lg', size?: number): number {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size;
  if (scale === 'lg') return 84;
  if (scale === 'md') return 52;
  return 38;
}

/**
 * Evolução do frasco SVG da Avenca:
 * - Suporta dropper, pump, jar, tube, spray, stick (Bastão) e other (Outros)
 * - Líquido dinâmico com menisco ondulado via computeBottleFillRatio
 * - Rótulo com clipPath limpo e cor customizável por CSS variable/prop
 */
export function ProductBottle({
  style = 'dropper',
  tone = 'cobalt',
  accentColor = null,
  volume = '30ml',
  usageCount = 0,
  fillRatio,
  scale = 'sm',
  size,
  label,
  className = '',
}: ProductBottleProps) {
  const uid = useId().replace(/:/g, '');
  const width = resolvePixelWidth(scale, size);
  const height = Math.round(width * 1.24);
  const ratio =
    typeof fillRatio === 'number' && Number.isFinite(fillRatio)
      ? Math.max(0.08, Math.min(1, fillRatio))
      : computeBottleFillRatio(volume, style, usageCount);

  const liquidColor = accentColor?.trim() ? accentColor.trim() : resolveToneColor(tone);
  const stroke = 'var(--text-primary)';
  const glassFill = 'var(--bg-surface)';
  const labelFill = 'var(--bg-surface)';
  const shortLabel = (label ?? '').trim().slice(0, 6).toUpperCase();

  // Compute liquid top Y inside bottle chamber per silhouette
  const chamber =
    style === 'jar'
      ? { top: 22, bottom: 44 }
      : style === 'tube'
      ? { top: 10, bottom: 38 }
      : style === 'stick'
      ? { top: 16, bottom: 39 }
      : style === 'other'
      ? { top: 17, bottom: 44 }
      : style === 'pump'
      ? { top: 20, bottom: 45 }
      : style === 'spray'
      ? { top: 18, bottom: 45 }
      : { top: 18, bottom: 45 }; // dropper

  const chamberHeight = chamber.bottom - chamber.top;
  const liquidTop = chamber.bottom - chamberHeight * ratio;
  const waveY = Number(liquidTop.toFixed(2));
  const wavePath = `M 4 ${waveY} Q 12 ${waveY - 1.7}, 20 ${waveY} T 36 ${waveY} L 36 48 L 4 48 Z`;

  return (
    <svg
      viewBox="0 0 40 50"
      width={width}
      height={height}
      fill="none"
      className={className}
      style={
        accentColor
          ? ({ '--bottle-accent': accentColor } as React.CSSProperties)
          : undefined
      }
      aria-hidden="true"
    >
      <defs>
        {style === 'pump' ? (
          <clipPath id={`body-${uid}`}>
            <rect x="9" y="20" width="22" height="25" rx="5" />
          </clipPath>
        ) : style === 'tube' ? (
          <clipPath id={`body-${uid}`}>
            <path d="M10 9h20l-2.6 29h-14.8L10 9Z" />
          </clipPath>
        ) : style === 'jar' ? (
          <clipPath id={`body-${uid}`}>
            <rect x="7" y="22" width="26" height="22" rx="6" />
          </clipPath>
        ) : style === 'spray' ? (
          <clipPath id={`body-${uid}`}>
            <rect x="10" y="18" width="20" height="27" rx="6" />
          </clipPath>
        ) : style === 'stick' ? (
          <clipPath id={`body-${uid}`}>
            <rect x="12" y="16" width="16" height="23" rx="2.5" />
          </clipPath>
        ) : style === 'other' ? (
          <clipPath id={`body-${uid}`}>
            <rect x="10" y="17" width="20" height="27" rx="8" />
          </clipPath>
        ) : (
          <clipPath id={`body-${uid}`}>
            <path d="M12 20c0-2 2-3 4-3h8c2 0 4 1 4 3v21a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20Z" />
          </clipPath>
        )}

        <clipPath id={`lbl-${uid}`}>
          {style === 'jar' ? (
            <rect x="11.5" y="28" width="17" height="10" rx="2" />
          ) : style === 'tube' ? (
            <rect x="13.5" y="16" width="13" height="13" rx="2" />
          ) : style === 'stick' ? (
            <rect x="14" y="22" width="12" height="12" rx="2" />
          ) : style === 'other' ? (
            <rect x="12.5" y="25" width="15" height="12" rx="3" />
          ) : style === 'dropper' ? (
            <rect x="14" y="25.5" width="12" height="12" rx="2" />
          ) : (
            <rect x="12.5" y="26" width="15" height="12" rx="2" />
          )}
        </clipPath>
      </defs>

      {style === 'pump' ? (
        <>
          <path d="M16 7h11v3h-5v5h-4v-5h-2V7Z" fill={stroke} />
          <rect x="13" y="15" width="14" height="5" rx="2" fill={glassFill} stroke={stroke} strokeWidth="1.5" />
          <rect x="9" y="20" width="22" height="25" rx="5" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <rect x="9" y="20" width="22" height="25" rx="5" stroke={stroke} strokeWidth="1.5" />
          <rect x="12.5" y="26" width="15" height="12" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : style === 'tube' ? (
        <>
          <path d="M10 9h20l-2.6 29h-14.8L10 9Z" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <path d="M10 9h20l-2.6 29h-14.8L10 9Z" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="9" y1="9" x2="31" y2="9" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="14.5" y="38" width="11" height="7" rx="1.5" fill={stroke} />
          <rect x="13.5" y="16" width="13" height="13" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : style === 'jar' ? (
        <>
          <rect x="8" y="16" width="24" height="6" rx="2.5" fill={stroke} />
          <rect x="7" y="22" width="26" height="22" rx="6" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <rect x="7" y="22" width="26" height="22" rx="6" stroke={stroke} strokeWidth="1.5" />
          <rect x="11.5" y="28" width="17" height="10" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : style === 'spray' ? (
        <>
          <rect x="16" y="6" width="8" height="7" rx="2" fill={stroke} />
          <circle cx="24" cy="9.5" r="1.4" fill={liquidColor} />
          <rect x="14" y="13" width="12" height="5" rx="1.5" fill={glassFill} stroke={stroke} strokeWidth="1.5" />
          <rect x="10" y="18" width="20" height="27" rx="6" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <rect x="10" y="18" width="20" height="27" rx="6" stroke={stroke} strokeWidth="1.5" />
          <rect x="12.5" y="26" width="15" height="12" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : style === 'stick' ? (
        <>
          {/* Solid domed balm tip */}
          <path d="M13.5 16v-3.5a6.5 6.5 0 0 1 13 0V16Z" fill={liquidColor} opacity="0.72" stroke={stroke} strokeWidth="1.4" />
          {/* Twist-up cylindrical body */}
          <rect x="12" y="16" width="16" height="23" rx="2.5" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <rect x="12" y="16" width="16" height="23" rx="2.5" stroke={stroke} strokeWidth="1.5" />
          {/* Twist base dial */}
          <rect x="12.5" y="39" width="15" height="5.5" rx="2" fill={stroke} />
          <line x1="16" y1="40.2" x2="16" y2="43.2" stroke={glassFill} strokeWidth="1" opacity="0.55" />
          <line x1="20" y1="40.2" x2="20" y2="43.2" stroke={glassFill} strokeWidth="1" opacity="0.55" />
          <line x1="24" y1="40.2" x2="24" y2="43.2" stroke={glassFill} strokeWidth="1" opacity="0.55" />
          <rect x="14" y="22" width="12" height="12" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : style === 'other' ? (
        <>
          {/* Minimal flat cap for universal container */}
          <rect x="13" y="11" width="14" height="5.5" rx="2" fill={stroke} />
          <rect x="10" y="17" width="20" height="27" rx="8" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <rect x="10" y="17" width="20" height="27" rx="8" stroke={stroke} strokeWidth="1.5" />
          <rect x="12.5" y="25" width="15" height="12" rx="3" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      ) : (
        <>
          <rect x="17" y="5" width="6" height="8" rx="3" fill={stroke} />
          <rect x="14" y="13" width="12" height="4" rx="1.5" fill={stroke} />
          <path d="M12 20c0-2 2-3 4-3h8c2 0 4 1 4 3v21a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20Z" fill={glassFill} />
          <g clipPath={`url(#body-${uid})`}>
            <path d={wavePath} fill={liquidColor} opacity="0.88" />
          </g>
          <path d="M12 20c0-2 2-3 4-3h8c2 0 4 1 4 3v21a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20Z" stroke={stroke} strokeWidth="1.5" />
          <rect x="14" y="25.5" width="12" height="12" rx="2" fill={labelFill} opacity="0.92" stroke={stroke} strokeWidth="0.6" />
        </>
      )}

      <g clipPath={`url(#lbl-${uid})`}>
        {shortLabel ? (
          <text
            x="20"
            y={style === 'tube' ? '24' : style === 'stick' ? '29.5' : style === 'other' ? '32.5' : '33.5'}
            textAnchor="middle"
            fontSize="4.2"
            fontWeight="700"
            fill={stroke}
          >
            {shortLabel}
          </text>
        ) : (
          <>
            <line
              x1="15.5"
              y1={style === 'tube' ? '21' : style === 'stick' ? '26.5' : style === 'other' ? '29.5' : '30.5'}
              x2="24.5"
              y2={style === 'tube' ? '21' : style === 'stick' ? '26.5' : style === 'other' ? '29.5' : '30.5'}
              stroke={stroke}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <line
              x1="16.5"
              y1={style === 'tube' ? '24.5' : style === 'stick' ? '30' : style === 'other' ? '33' : '34'}
              x2="22.5"
              y2={style === 'tube' ? '24.5' : style === 'stick' ? '30' : style === 'other' ? '33' : '34'}
              stroke={stroke}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </>
        )}
      </g>
    </svg>
  );
}
