'use client';

import React from 'react';
import styles from './Slider.module.scss';

export interface SliderStepOption {
  value: number;
  label: string;
}

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  options?: SliderStepOption[];
  id?: string;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  options,
  id,
}: SliderProps) {
  const activeOption = options?.find((o) => o.value === value);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        <span className={styles.valueLabel}>
          {activeOption ? `${activeOption.value} · ${activeOption.label}` : value}
        </span>
      </div>

      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={styles.range}
      />

      {options && options.length > 0 ? (
        <div
          className={styles.steps}
          style={{ '--step-count': options.length } as React.CSSProperties}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`${styles.stepBtn} ${active ? styles.stepActive : ''}`}
                onClick={() => onChange(opt.value)}
                aria-pressed={active}
              >
                <span className={styles.stepNum}>{opt.value}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
