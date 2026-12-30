import React from 'react';
import styles from './ProgressBar.module.scss';

export interface ProgressBarProps {
  value: number;
  max: number;
  markerValue?: number;
  thin?: boolean;
  label?: string;
}

export function ProgressBar({
  value,
  max,
  markerValue,
  thin = false,
  label,
}: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const markerPct =
    typeof markerValue === 'number'
      ? Math.max(0, Math.min(100, (markerValue / safeMax) * 100))
      : null;

  return (
    <div
      className={`${styles.track} ${thin ? styles.thin : ''}`}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-label={label}
    >
      <div className={styles.fill} style={{ width: `${pct}%` }} />
      {markerPct !== null && markerPct > 0 && markerPct < 100 ? (
        <span className={styles.marker} style={{ left: `${markerPct}%` }} aria-hidden="true" />
      ) : null}
    </div>
  );
}
