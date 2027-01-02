'use client';

import React from 'react';

export type GuideTopicKind = 'rosacea' | 'purging_vs_barrier' | 'seasonal_dryness';

export function GuideTopicIllustration({
  kind,
  size = 180,
}: {
  kind: GuideTopicKind;
  size?: number;
}) {
  if (kind === 'rosacea') {
    return (
      <svg viewBox="0 0 200 90" width={size} height={Math.round(size * 0.45)} fill="none" aria-hidden="true">
        <rect x="6" y="8" width="88" height="74" rx="10" fill="var(--accent-red-soft)" stroke="var(--accent-red-border)" strokeWidth="1.5" />
        <circle cx="50" cy="40" r="18" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="1.5" />
        <ellipse cx="42" cy="44" rx="5" ry="4" fill="var(--accent-red)" opacity="0.55" />
        <ellipse cx="58" cy="44" rx="5" ry="4" fill="var(--accent-red)" opacity="0.55" />
        <text x="50" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--accent-red)">Flushing / Calor</text>

        <rect x="106" y="8" width="88" height="74" rx="10" fill="var(--accent-green-soft)" stroke="var(--accent-green-border)" strokeWidth="1.5" />
        <circle cx="150" cy="40" r="18" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="1.5" />
        <circle cx="150" cy="40" r="10" fill="var(--accent-green)" opacity="0.22" />
        <text x="150" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--accent-green)">Centella + Azelaico</text>
      </svg>
    );
  }

  if (kind === 'purging_vs_barrier') {
    return (
      <svg viewBox="0 0 200 90" width={size} height={Math.round(size * 0.45)} fill="none" aria-hidden="true">
        <rect x="6" y="8" width="88" height="74" rx="10" fill="var(--brand-accent-soft)" stroke="var(--brand-accent-border)" strokeWidth="1.5" />
        <path d="M24 52 H76" stroke="var(--text-primary)" strokeWidth="2" />
        <circle cx="40" cy="36" r="5" fill="var(--brand-primary)" />
        <circle cx="58" cy="32" r="4" fill="var(--brand-primary)" />
        <text x="50" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--text-primary)">Purging: Zona acneica</text>

        <rect x="106" y="8" width="88" height="74" rx="10" fill="var(--accent-red-soft)" stroke="var(--accent-red-border)" strokeWidth="1.5" />
        <path d="M124 52 L138 46 L152 54 L166 47 L176 52" stroke="var(--accent-red)" strokeWidth="2" strokeLinecap="round" />
        <ellipse cx="150" cy="34" rx="18" ry="8" fill="var(--accent-red)" opacity="0.3" />
        <text x="150" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--accent-red)">Quebra: Ardência difusa</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 200 90" width={size} height={Math.round(size * 0.45)} fill="none" aria-hidden="true">
      <rect x="6" y="8" width="88" height="74" rx="10" fill="var(--bg-subtle)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <path d="M24 52 H76" stroke="var(--text-primary)" strokeWidth="2" />
      <path d="M36 48 V26 M50 48 V22 M64 48 V26" stroke="var(--brand-primary)" strokeWidth="1.8" strokeDasharray="3 3" />
      <text x="50" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--text-secondary)">Perda TEWL sem selo</text>

      <rect x="106" y="8" width="88" height="74" rx="10" fill="var(--accent-green-soft)" stroke="var(--accent-green-border)" strokeWidth="1.5" />
      <rect x="122" y="42" width="56" height="10" rx="4" fill="var(--accent-green)" opacity="0.45" stroke="var(--accent-green)" strokeWidth="1.2" />
      <text x="150" y="74" textAnchor="middle" fontSize="8" fontWeight="600" fill="var(--accent-green)">Ceramidas selando água</text>
    </svg>
  );
}
