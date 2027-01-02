'use client';

import React from 'react';
import type { PlantStage as PlantStageKey } from '@/core/avenca/types';
import styles from './Avenca.module.scss';

export interface PlantStageProps {
  stage: PlantStageKey;
  watering?: boolean;
  size?: number;
  className?: string;
}

/**
 * Ilustração SVG autoral da Avenca nos 5 estágios (seed, sprout, growing, radiant, thirsty)
 * com animação sutil de rega (~1.9s) quando `watering={true}`.
 */
export function PlantStage({
  stage,
  watering = false,
  size = 86,
  className = '',
}: PlantStageProps) {
  const leafColor = stage === 'thirsty' ? 'var(--accent-amber)' : 'var(--accent-green)';
  const leafSoft = stage === 'thirsty' ? 'var(--accent-amber-soft)' : 'var(--accent-green-soft)';
  const potColor = 'var(--brand-accent)';
  const ink = 'var(--text-primary)';

  return (
    <div
      className={`${styles.plantWrap} ${watering ? styles.plantWatering : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 96 96"
        width={size}
        height={size}
        fill="none"
        aria-hidden="true"
      >
        {/* Radiant glow halo */}
        {stage === 'radiant' || watering ? (
          <circle
            cx="48"
            cy="44"
            r="34"
            fill={stage === 'radiant' ? 'var(--brand-accent-soft)' : 'var(--accent-green-soft)'}
            className={watering ? styles.plantGlow : undefined}
          />
        ) : null}

        {/* Water droplets during watering animation */}
        {watering ? (
          <g className={styles.waterDrops}>
            <path
              d="M34 10 C34 10, 30 16, 30 18.5 A4 4 0 0 0 38 18.5 C38 16, 34 10, 34 10 Z"
              fill="var(--brand-primary)"
            />
            <path
              d="M50 6 C50 6, 46 12, 46 14.5 A4 4 0 0 0 54 14.5 C54 12, 50 6, 50 6 Z"
              fill="var(--brand-primary)"
            />
            <path
              d="M64 13 C64 13, 60.5 18, 60.5 20 A3.5 3.5 0 0 0 67.5 20 C67.5 18, 64 13, 64 13 Z"
              fill="var(--brand-primary)"
            />
          </g>
        ) : null}

        {/* Foliage by stage */}
        <g className={watering ? styles.plantBounce : undefined}>
          {stage === 'seed' ? (
            <>
              <path
                d="M48 64 C48 53, 44 47, 50 43 C54 41, 57 44, 54 48 C52 50, 50 48, 51 46"
                stroke={leafColor}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <circle cx="51" cy="46" r="2.3" fill={leafColor} />
            </>
          ) : stage === 'sprout' ? (
            <>
              <path d="M48 64 C47 52, 41 44, 34 39" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <path d="M48 64 C50 51, 56 42, 63 36" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <ellipse cx="33" cy="38" rx="6" ry="4" transform="rotate(-22 33 38)" fill={leafColor} stroke={ink} strokeWidth="1.4" />
              <ellipse cx="64" cy="35" rx="6" ry="4" transform="rotate(24 64 35)" fill={leafColor} stroke={ink} strokeWidth="1.4" />
              <circle cx="48" cy="46" r="4" fill={leafSoft} stroke={leafColor} strokeWidth="1.6" />
            </>
          ) : stage === 'thirsty' ? (
            <>
              <path d="M48 64 C43 52, 33 50, 26 57" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <path d="M48 64 C53 51, 63 50, 70 57" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <path d="M48 64 C48 52, 50 44, 54 41" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
              <ellipse cx="26" cy="58" rx="5.5" ry="3.4" transform="rotate(26 26 58)" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <ellipse cx="70" cy="58" rx="5.5" ry="3.4" transform="rotate(-24 70 58)" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <ellipse cx="55" cy="41" rx="4.5" ry="3" transform="rotate(14 55 41)" fill={leafColor} stroke={ink} strokeWidth="1.3" />
            </>
          ) : (
            <>
              {/* Growing & Radiant fern fronds */}
              <path d="M48 64 C45 48, 35 35, 22 31" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <path d="M48 64 C48 45, 48 31, 49 21" stroke={ink} strokeWidth="2" strokeLinecap="round" />
              <path d="M48 64 C52 48, 62 36, 74 31" stroke={ink} strokeWidth="2" strokeLinecap="round" />

              {/* Left frond pinnae */}
              <circle cx="33" cy="41" r="4" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="27" cy="35" r="3.8" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="21" cy="31" r="3.3" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="38" cy="47" r="3.6" fill={leafColor} stroke={ink} strokeWidth="1.3" />

              {/* Center frond pinnae */}
              <circle cx="44" cy="34" r="3.8" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="53" cy="32" r="3.8" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="49" cy="22" r="4.2" fill={leafColor} stroke={ink} strokeWidth="1.3" />

              {/* Right frond pinnae */}
              <circle cx="63" cy="41" r="4" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="69" cy="35" r="3.8" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="75" cy="31" r="3.3" fill={leafColor} stroke={ink} strokeWidth="1.3" />
              <circle cx="58" cy="47" r="3.6" fill={leafColor} stroke={ink} strokeWidth="1.3" />

              {stage === 'radiant' ? (
                <>
                  <path d="M48 11 L49.4 14.2 L52.6 15.6 L49.4 17 L48 20.2 L46.6 17 L43.4 15.6 L46.6 14.2 Z" fill="var(--brand-primary)" />
                  <circle cx="25" cy="22" r="2.2" fill="var(--brand-accent)" stroke={ink} strokeWidth="1" />
                  <circle cx="72" cy="22" r="2.2" fill="var(--brand-accent)" stroke={ink} strokeWidth="1" />
                </>
              ) : null}
            </>
          )}
        </g>

        {/* Soil & Pot */}
        <ellipse cx="48" cy="64" rx="18" ry="4" fill="var(--text-secondary)" stroke={ink} strokeWidth="1.5" />
        <path d="M30 64 L35 84 C35.5 86, 37.5 87, 40 87 L56 87 C58.5 87, 60.5 86, 61 84 L66 64 Z" fill={potColor} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="27" y="60" width="42" height="6" rx="2.5" fill="var(--bg-surface)" stroke={ink} strokeWidth="1.8" />
      </svg>
    </div>
  );
}
