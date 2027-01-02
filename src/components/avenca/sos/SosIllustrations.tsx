'use client';

import React from 'react';

export function ClinicalFaceSvg({
  severity,
  size = 96,
}: {
  severity: number;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(5, severity));
  const rednessOpacity = clamped === 0 ? 0.08 : 0.16 + clamped * 0.14;
  const spotColor = clamped >= 3 ? 'var(--accent-red)' : 'var(--accent-amber)';

  return (
    <svg viewBox="0 0 96 110" width={size} height={Math.round(size * 1.14)} fill="none" aria-hidden="true">
      <path
        d="M20 38 C20 14, 76 14, 76 38 L74 68 C72 88, 58 98, 48 98 C38 98, 24 88, 22 68 Z"
        fill="var(--bg-surface)"
        stroke="var(--text-primary)"
        strokeWidth="2"
      />
      {/* Eyes */}
      <circle cx="36" cy="46" r="2.3" fill="var(--text-primary)" />
      <circle cx="60" cy="46" r="2.3" fill="var(--text-primary)" />
      {/* Dynamic inflammation / redness */}
      {clamped > 0 ? (
        <>
          <ellipse cx="32" cy="60" rx="9" ry="7" fill={spotColor} opacity={rednessOpacity} />
          <ellipse cx="64" cy="60" rx="9" ry="7" fill={spotColor} opacity={rednessOpacity} />
          {clamped >= 3 ? (
            <ellipse cx="48" cy="79" rx="11" ry="6" fill={spotColor} opacity={rednessOpacity * 0.9} />
          ) : null}
          {clamped >= 4 ? (
            <ellipse cx="48" cy="27" rx="14" ry="5" fill={spotColor} opacity={rednessOpacity * 0.8} />
          ) : null}
        </>
      ) : (
        <ellipse cx="48" cy="60" rx="16" ry="12" fill="var(--accent-green-soft)" opacity="0.6" />
      )}
      <path
        d={clamped >= 3 ? 'M41 74 Q48 70 55 74' : 'M41 72 Q48 77 55 72'}
        stroke="var(--text-primary)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ClinicalBodySvg({
  severity,
  size = 96,
}: {
  severity: number;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(5, severity));
  const rednessOpacity = clamped === 0 ? 0.08 : 0.16 + clamped * 0.14;
  const spotColor = clamped >= 3 ? 'var(--accent-red)' : 'var(--accent-amber)';

  return (
    <svg viewBox="0 0 96 110" width={size} height={Math.round(size * 1.14)} fill="none" aria-hidden="true">
      <circle cx="48" cy="18" r="10" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="2" />
      <path
        d="M28 34 C28 30, 68 30, 68 34 L74 66 L64 68 L62 48 L60 100 L50 100 L48 68 L46 100 L36 100 L34 48 L32 68 L22 66 Z"
        fill="var(--bg-surface)"
        stroke="var(--text-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {clamped > 0 ? (
        <>
          <circle cx="40" cy="48" r="7" fill={spotColor} opacity={rednessOpacity} />
          <circle cx="56" cy="54" r="7" fill={spotColor} opacity={rednessOpacity} />
          {clamped >= 3 ? (
            <circle cx="48" cy="40" r="6" fill={spotColor} opacity={rednessOpacity * 0.85} />
          ) : null}
        </>
      ) : (
        <circle cx="48" cy="50" r="11" fill="var(--accent-green-soft)" opacity="0.6" />
      )}
    </svg>
  );
}
