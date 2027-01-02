'use client';

import React from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import styles from '@/components/today/TodayCard.module.scss';

export function LayersTodayCard() {
  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/layers" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <Layers size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.titleRow}>
              <span className={styles.title}>Layers</span>
              <span className={styles.tag}>Aguardando port</span>
            </span>
            <span className={styles.summary}>
              Pronto para receber a migração completa (R2 + trilhas + player)
            </span>
          </span>
        </Link>
        <span className={styles.points}>Em breve</span>
      </div>
    </div>
  );
}
