'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { CalendarDays, Shield } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getStreakModules } from '@/core/moduleRegistry';
import { formatWeekdayInitial } from '@/core/time';
import { computeGoalProgress } from '@/modules/goals/logic';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './ProgressView.module.scss';

export function ProgressView() {
  const { state, logicalToday, streak } = useHub();
  const streakModules = useMemo(() => getStreakModules(), []);

  const goals = useMemo(
    () => state.goals.map((g) => computeGoalProgress(g, state.events, logicalToday)),
    [state.goals, state.events, logicalToday]
  );

  return (
    <>
      <PageHeader title="Progresso" subtitle="Ofensiva, 7 dias e metas" />

      <div className={styles.page}>
        <div className={styles.grid}>
          <div className={styles.column}>
            <Card>
              <div className={styles.sectionCard}>
                <div className={styles.scoreRow}>
                  <p className={styles.scoreMain}>
                    {streak.todayPoints}{' '}
                    <span className={styles.scoreDenom}>/ {streak.dailyFullGoal} pts</span>
                  </p>
                  <span className={styles.metricSub}>Piso diário: {streak.dailyFloor} pts</span>
                </div>

                <ProgressBar
                  value={streak.todayPoints}
                  max={streak.dailyFullGoal}
                  markerValue={streak.dailyFloor}
                  label="Bateria do dia"
                />

                <div className={styles.metricsRow}>
                  <div className={styles.metricBox}>
                    <span className={styles.metricLabel}>
                      <CalendarDays size={13} strokeWidth={1.75} aria-hidden="true" />
                      Streak atual
                    </span>
                    <span className={styles.metricValue}>{streak.currentStreak} dias</span>
                    <span className={styles.metricSub}>Recorde: {streak.longestStreak}</span>
                  </div>
                  <div className={`${styles.metricBox} ${styles.metricBoxShield}`}>
                    <span className={styles.metricLabel}>
                      <Shield size={13} strokeWidth={1.75} aria-hidden="true" />
                      Escudos
                    </span>
                    <span className={styles.metricValue}>
                      {streak.shields} / {streak.maxShields}
                    </span>
                    <span className={styles.metricSub}>
                      {streak.shields >= streak.maxShields
                        ? 'Reserva cheia'
                        : `${streak.daysTowardNextShield}/${streak.shieldEveryDays} p/ +1`}
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            <div className={styles.block}>
              <SectionHeader title="Histórico de 7 dias" />
              <Card compact>
                <div className={styles.daysStrip}>
                  {streak.recentDays.map((day) => {
                    const isToday = day.logicalDate === logicalToday;
                    const cls =
                      day.status === 'completed'
                        ? styles.dotCompleted
                        : day.status === 'qualified'
                        ? styles.dotQualified
                        : day.status === 'shielded'
                        ? styles.dotShielded
                        : day.status === 'missed'
                        ? styles.dotMissed
                        : '';
                    return (
                      <div key={day.logicalDate} className={styles.dayCell}>
                        <span
                          className={`${styles.dayDot} ${cls} ${isToday ? styles.dotToday : ''}`}
                          title={`${day.logicalDate}: ${day.points} pts (${day.status})`}
                        >
                          {day.status === 'shielded' ? 'E' : day.points}
                        </span>
                        <span className={styles.dayLabel}>
                          {isToday ? 'Hoje' : formatWeekdayInitial(day.logicalDate)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>

          <div className={styles.column}>
            <div className={styles.block}>
              <SectionHeader title="Pontos de hoje por módulo" />
              <Card compact>
                <div className={styles.breakdownList}>
                  {streakModules.map((mod) => {
                    const max = state.settings.moduleWeights[mod.id] ?? 0;
                    const val = streak.todayByModule[mod.id] ?? 0;
                    return (
                      <div key={mod.id} className={styles.breakdownRow}>
                        <span>{mod.shortName}</span>
                        <ProgressBar value={val} max={Math.max(1, max)} thin label={mod.shortName} />
                        <span className={styles.breakdownVal}>
                          {val}/{max} pt
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            <div className={styles.block}>
              <SectionHeader
                title="Metas"
                action={
                  <Link href="/metas" className={styles.inlineLink}>
                    Gerenciar
                  </Link>
                }
              />
              <Card compact>
                <div className={styles.sectionCard}>
                  {goals.slice(0, 4).map((item) => (
                    <div key={item.goal.id} className={styles.goalItem}>
                      <div className={styles.goalTop}>
                        <span>{item.goal.title}</span>
                        <span className={styles.goalNums}>
                          {item.current}/{item.target} {item.goal.unit}
                        </span>
                      </div>
                      <ProgressBar
                        value={item.current}
                        max={item.target}
                        thin
                        label={item.goal.title}
                      />
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
