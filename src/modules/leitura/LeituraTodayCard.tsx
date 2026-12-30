'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import styles from '@/components/today/TodayCard.module.scss';

export function LeituraTodayCard() {
  const { state, streak, logReading } = useHub();
  const activeBook = state.books.find((b) => b.status === 'reading');
  const weight = state.settings.moduleWeights.leitura;
  const pts = streak.todayByModule.leitura;
  const done = pts >= weight;

  const summary = activeBook
    ? activeBook.totalPages
      ? `${activeBook.title} · pág. ${activeBook.currentPage}/${activeBook.totalPages}`
      : activeBook.title
    : 'Nenhum livro em andamento';

  return (
    <div className={styles.card}>
      <div className={styles.top}>
        <Link href="/leitura" className={styles.linkMain}>
          <span className={styles.iconBox}>
            <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className={styles.copy}>
            <span className={styles.title}>Leitura</span>
            <span className={styles.summary}>{summary}</span>
          </span>
        </Link>
        <span className={`${styles.points} ${done ? styles.pointsDone : ''}`}>
          {pts}/{weight} pts
        </span>
      </div>

      {activeBook ? (
        <div className={styles.quickRow}>
          <button
            type="button"
            className={styles.quickChip}
            onClick={() => logReading({ unit: 'pages', amount: 15, note: '', bookId: activeBook.id })}
          >
            +15 págs
          </button>
          <button
            type="button"
            className={styles.quickChip}
            onClick={() =>
              logReading({ unit: 'minutes', amount: 20, note: '', bookId: activeBook.id })
            }
          >
            +20 min
          </button>
        </div>
      ) : null}
    </div>
  );
}
