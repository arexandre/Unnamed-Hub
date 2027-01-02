'use client';

import React from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import styles from '@/components/today/TodayCard.module.scss';

export function FinancasTodayCard() {
  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/financas" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <Wallet size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.titleRow}>
              <span className={styles.title}>Finanças</span>
              <span className={styles.tag}>Core</span>
            </span>
            <span className={styles.summary}>
              Contas, lançamentos, contas fixas e tetos mensais
            </span>
          </span>
        </Link>
        <span className={styles.points}>Abrir</span>
      </div>
    </div>
  );
}
