'use client';

import React from 'react';
import styles from './Toggle.module.scss';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`${styles.row} ${disabled ? styles.disabled : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.copy}>
        <span className={styles.label}>{label}</span>
        {description ? <span className={styles.description}>{description}</span> : null}
      </span>
      <span className={`${styles.switch} ${checked ? styles.checked : ''}`} aria-hidden="true">
        <span className={styles.track}>
          <span className={styles.thumb} />
        </span>
      </span>
    </button>
  );
}
