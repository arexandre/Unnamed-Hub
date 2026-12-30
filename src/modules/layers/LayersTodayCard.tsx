'use client';

import React from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import styles from '@/components/today/TodayCard.module.scss';

export function LayersTodayCard() {
  const { state, logicalToday, streak, simulateLayersLesson } = useHub();
  const todayCount = state.layersLogs.filter((l) => l.logicalDate === logicalToday).length;
  const weight = state.settings.moduleWeights.layers;
  const pts = streak.todayByModule.layers;
  const done = pts >= weight;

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
              <span className={styles.tag}>Ponte</span>
            </span>
            <span className={styles.summary}>
              {todayCount > 0
                ? `${todayCount} aula(s) simulada(s) hoje`
                : 'Integração externa prevista'}
            </span>
          </span>
        </Link>
        <span className={`${styles.points} ${done ? styles.pointsDone : ''}`}>
          {pts}/{weight} pts
        </span>
      </div>

      {!done ? (
        <div className={styles.quickRow}>
          <button
            type="button"
            className={styles.quickChip}
            onClick={() => simulateLayersLesson('Aula concluída (simulada)', 30)}
          >
            Simular aula concluída
          </button>
        </div>
      ) : null}
    </div>
  );
}
