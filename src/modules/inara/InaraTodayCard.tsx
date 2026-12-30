'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Home } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import styles from '@/components/today/TodayCard.module.scss';

export function InaraTodayCard() {
  const { state, streak, toggleInaraTask } = useHub();
  const pending = state.inaraTasks.filter((t) => !t.completed);
  const weight = state.settings.moduleWeights.inara;
  const pts = streak.todayByModule.inara;
  const done = pts >= weight;
  const topTask = pending[0];

  const summary =
    pending.length > 0
      ? `${pending.length} pendente(s) · ${topTask.title}`
      : 'Todas as tarefas em dia';

  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/inara" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <Home size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.title}>Inara</span>
            <span className={styles.summary}>{summary}</span>
          </span>
        </Link>
        <span className={`${styles.points} ${done ? styles.pointsDone : ''}`}>
          {pts}/{weight} pt
        </span>
      </div>

      {topTask ? (
        <div className={styles.quickRow}>
          <button
            type="button"
            className={styles.quickChip}
            onClick={() => toggleInaraTask(topTask.id)}
          >
            <Check size={14} strokeWidth={2} aria-hidden="true" />
            <span>Concluir: {topTask.title}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
