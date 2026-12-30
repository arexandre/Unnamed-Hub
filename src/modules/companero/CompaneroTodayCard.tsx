'use client';

import React from 'react';
import Link from 'next/link';
import { Utensils } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import styles from '@/components/today/TodayCard.module.scss';
import { getSatietyLabel } from './logic';

export function CompaneroTodayCard() {
  const { state, logicalToday, streak, addMeal } = useHub();
  const todayMeals = state.meals.filter((m) => m.logicalDate === logicalToday);
  const weight = state.settings.moduleWeights.companero;
  const pts = streak.todayByModule.companero;
  const done = pts >= weight;

  const summary =
    todayMeals.length > 0
      ? `${todayMeals.length} refeição(ões) · última: ${todayMeals[0].mealLabel} (${getSatietyLabel(todayMeals[0].satiety)})`
      : 'Nenhuma refeição registrada hoje';

  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/companero" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <Utensils size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.title}>Compañero</span>
            <span className={styles.summary}>{summary}</span>
          </span>
        </Link>
        <span className={`${styles.points} ${done ? styles.pointsDone : ''}`}>
          {pts}/{weight} pt
        </span>
      </div>

      <div className={styles.quickRow}>
        <button
          type="button"
          className={styles.quickChip}
          onClick={() => addMeal({ mealLabel: 'Almoço', satiety: 2, note: '' })}
        >
          + Almoço (Bem)
        </button>
        <button
          type="button"
          className={styles.quickChip}
          onClick={() => addMeal({ mealLabel: 'Jantar', satiety: 2, note: '' })}
        >
          + Jantar (Bem)
        </button>
      </div>
    </div>
  );
}
