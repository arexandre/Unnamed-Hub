'use client';

import React, { useEffect, useState } from 'react';
import { useAppearance } from '@/core/AppearanceProvider';
import { BrandMark } from '@/components/ui/BrandMark';
import {
  LOADING_SLOW_AFTER_MS,
  resolveLoadingDelay,
  type LoadingVariant,
} from '@/core/ui/loadingTiming';
import styles from './HubLoadingScreen.module.scss';

export interface HubLoadingScreenProps {
  variant?: LoadingVariant;
  label?: string;
  /** Padrão: 0 (fullscreen) / 150 (panel). Evita flash em respostas rápidas. */
  delayMs?: number;
  onRetry?: () => void;
  /** Ativa a transição de saída (fade) antes de desmontar. */
  exiting?: boolean;
}

export function HubLoadingScreen({
  variant = 'panel',
  label,
  delayMs,
  onRetry,
  exiting = false,
}: HubLoadingScreenProps) {
  const { effectiveAppearance } = useAppearance();
  const delay = resolveLoadingDelay(variant, delayMs);
  const [visible, setVisible] = useState(delay === 0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const showTimer = delay > 0 ? window.setTimeout(() => setVisible(true), delay) : null;
    const slowTimer = window.setTimeout(() => setSlow(true), LOADING_SLOW_AFTER_MS);
    return () => {
      if (showTimer !== null) window.clearTimeout(showTimer);
      window.clearTimeout(slowTimer);
    };
  }, [delay]);

  const handleRetry = () => {
    if (onRetry) onRetry();
    else window.location.reload();
  };

  const rootClass = `${styles.root} ${variant === 'fullscreen' ? styles.fullscreen : styles.panel} ${
    exiting ? styles.exiting : ''
  }`;

  if (!visible) {
    return <div className={`${styles.placeholder} ${variant === 'panel' ? styles.panel : ''}`} aria-busy="true" />;
  }

  const monogramChar = (effectiveAppearance.greetingName || 'H').charAt(0);

  return (
    <div
      className={rootClass}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label || 'Carregando'}
    >
      <div className={styles.content}>
        <span className={styles.mark}>
          <BrandMark icon={effectiveAppearance.brandIcon ?? 'stars'} monogramChar={monogramChar} size={40} />
        </span>
        <span className={styles.bar} aria-hidden="true">
          <span className={styles.barFill} />
        </span>
        {slow ? (
          <div className={styles.slow}>
            <p className={styles.slowText}>Demorando mais que o normal...</p>
            <button type="button" className={styles.retry} onClick={handleRetry}>
              Tentar novamente
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
