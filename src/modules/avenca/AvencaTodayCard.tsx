'use client';

import React from 'react';
import Link from 'next/link';
import { CheckSquare } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getCurrentTurn } from '@/core/time';
import styles from '@/components/today/TodayCard.module.scss';

export function AvencaTodayCard() {
  const { state, logicalToday, streak, completeAvencaTurn } = useHub();
  const turn = getCurrentTurn();
  const turnLabel = turn === 'manha' ? 'Manhã' : 'Noite';
  const turnSteps = state.avencaSteps.filter((s) => s.turn === turn);
  const checkedIds = state.avencaDays[logicalToday]?.checkedStepIds ?? [];
  const doneCount = turnSteps.filter((s) => checkedIds.includes(s.id)).length;
  const turnDone = turnSteps.length > 0 && doneCount === turnSteps.length;

  const weight = state.settings.moduleWeights.avenca;
  const pts = streak.todayByModule.avenca;
  const fullPts = pts >= weight;

  const summary =
    turnSteps.length > 0
      ? `Turno ${turnLabel}: ${doneCount}/${turnSteps.length} passos`
      : 'Sem passos configurados';

  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/avenca" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <CheckSquare size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.title}>Avenca</span>
            <span className={styles.summary}>{summary}</span>
          </span>
        </Link>
        <span className={`${styles.points} ${fullPts ? styles.pointsDone : ''}`}>
          {pts}/{weight} pts
        </span>
      </div>

      {!turnDone && turnSteps.length > 0 ? (
        <div className={styles.quickRow}>
          <button
            type="button"
            className={styles.quickChip}
            onClick={() => completeAvencaTurn(turn)}
          >
            Concluir turno ({turnLabel})
          </button>
        </div>
      ) : null}
    </div>
  );
}
