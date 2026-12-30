'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import styles from '@/components/today/TodayCard.module.scss';

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function FinancasTodayCard() {
  const { state } = useHub();

  const { expenses, savings } = useMemo(() => {
    let exp = 0;
    let sav = 0;
    for (const item of state.financeEntries) {
      if (item.type === 'expense') exp += item.amount;
      else sav += item.amount;
    }
    return { expenses: exp, savings: sav };
  }, [state.financeEntries]);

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
              <span className={styles.tag}>Preview</span>
            </span>
            <span className={styles.summary}>
              Economia {formatBrl(savings)} · Gastos {formatBrl(expenses)}
            </span>
          </span>
        </Link>
        <span className={styles.points}>Fase 3</span>
      </div>
    </div>
  );
}
