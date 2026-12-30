'use client';

import React from 'react';
import Link from 'next/link';
import { Dumbbell } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getCurrentTurn } from '@/core/time';
import styles from '@/components/today/TodayCard.module.scss';

export function AcademiaTodayCard() {
  const { state, logicalToday, streak, addWorkout } = useHub();
  const todayWorkout = state.workouts.find((w) => w.logicalDate === logicalToday);
  const weight = state.settings.moduleWeights.academia;
  const pts = streak.todayByModule.academia;
  const done = pts >= weight;
  const turn = getCurrentTurn() === 'manha' ? 'Manhã' : 'Noite';

  const summary = todayWorkout
    ? `${todayWorkout.type} · ${todayWorkout.turn}${todayWorkout.durationMinutes ? ` · ${todayWorkout.durationMinutes} min` : ''}`
    : 'Nenhum check-in hoje';

  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/academia" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <Dumbbell size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.title}>Academia</span>
            <span className={styles.summary}>{summary}</span>
          </span>
        </Link>
        <span className={`${styles.points} ${done ? styles.pointsDone : ''}`}>
          {pts}/{weight} pts
        </span>
      </div>

      {!done ? (
        <div className={styles.quickRow}>
          {(['Inferiores', 'Superiores', 'Cardio', 'Descanso planejado'] as const).map((type) => (
            <button
              key={type}
              type="button"
              className={styles.quickChip}
              onClick={() => addWorkout({ type, turn, note: '' })}
            >
              {type === 'Descanso planejado' ? 'Descanso' : type}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
