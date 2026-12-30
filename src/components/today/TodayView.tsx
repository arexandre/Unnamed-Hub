'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { CalendarDays, Shield } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { getEnabledModules } from '@/core/moduleRegistry';
import {
  formatLogicalDatePtBr,
  formatShortDate,
  formatWeekdayInitial,
} from '@/core/time';
import type { ModuleId } from '@/core/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import { AcademiaTodayCard } from '@/modules/academia/AcademiaTodayCard';
import { AvencaTodayCard } from '@/modules/avenca/AvencaTodayCard';
import { CompaneroTodayCard } from '@/modules/companero/CompaneroTodayCard';
import { FinancasTodayCard } from '@/modules/financas/FinancasTodayCard';
import { computeGoalProgress } from '@/modules/goals/logic';
import { InaraTodayCard } from '@/modules/inara/InaraTodayCard';
import { LayersTodayCard } from '@/modules/layers/LayersTodayCard';
import { LeituraTodayCard } from '@/modules/leitura/LeituraTodayCard';
import styles from './TodayView.module.scss';

function renderModuleCard(moduleId: ModuleId) {
  switch (moduleId) {
    case 'academia':
      return <AcademiaTodayCard key={moduleId} />;
    case 'leitura':
      return <LeituraTodayCard key={moduleId} />;
    case 'avenca':
      return <AvencaTodayCard key={moduleId} />;
    case 'companero':
      return <CompaneroTodayCard key={moduleId} />;
    case 'inara':
      return <InaraTodayCard key={moduleId} />;
    case 'layers':
      return <LayersTodayCard key={moduleId} />;
    case 'financas':
      return <FinancasTodayCard key={moduleId} />;
  }
}

export function TodayView() {
  const { state, hydrated, logicalToday, realClock, streak } = useHub();

  const enabledModules = useMemo(
    () => getEnabledModules(state.settings.enabledModules),
    [state.settings.enabledModules]
  );

  const frequencyGoals = useMemo(
    () =>
      state.goals
        .filter((g) => g.kind === 'frequency')
        .slice(0, 3)
        .map((g) => computeGoalProgress(g, state.events, logicalToday)),
    [state.goals, state.events, logicalToday]
  );

  const statusMeta = useMemo(() => {
    switch (streak.todayStatus) {
      case 'completed':
        return { label: 'Dia completo', cls: styles.statusOk };
      case 'qualified':
        return { label: 'Piso atingido', cls: styles.statusOk };
      case 'shielded':
        return { label: 'Escudo usado', cls: styles.statusShield };
      case 'missed':
        return { label: 'Abaixo do piso', cls: styles.statusAlert };
      default:
        return { label: 'Em andamento', cls: '' };
    }
  }, [streak.todayStatus]);

  const pointsRemaining = Math.max(0, streak.dailyFloor - streak.todayPoints);
  const dateSubtitle = hydrated
    ? formatLogicalDatePtBr(logicalToday)
    : 'Carregando dia lógico...';

  return (
    <>
      <PageHeader
        title="Hub"
        subtitle={dateSubtitle}
        right={
          state.settings.simulatedDayOffset !== 0 ? (
            <Link href="/sistema" className={styles.simLinkChip}>
              Simulação +{state.settings.simulatedDayOffset}d
            </Link>
          ) : undefined
        }
      />

      <div className={styles.page}>
        {hydrated && realClock.isLateNightWindow && state.settings.simulatedDayOffset === 0 ? (
          <p className={styles.notice}>
            Agora são {realClock.timeLabel} (America/Sao_Paulo). Antes das 04:00, os check-ins
            ainda contam para o dia lógico {formatShortDate(logicalToday)}.
          </p>
        ) : null}

        {streak.lastShieldUsedDate && streak.lastShieldUsedDate === logicalToday ? (
          <p className={`${styles.notice} ${styles.noticeShield}`}>
            Dia fechado abaixo do piso. 1 escudo automático preservou seu streak.
          </p>
        ) : null}

        <Card>
          <div className={styles.batteryCard}>
            <div className={styles.batteryTop}>
              <span className={styles.batteryLabel}>Bateria do Dia</span>
              <span className={`${styles.batteryStatus} ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
            </div>

            <div className={styles.scoreRow}>
              <p className={styles.scoreMain}>
                {streak.todayPoints}{' '}
                <span className={styles.scoreDenom}>/ {streak.dailyFullGoal} pts</span>
              </p>
              <span className={styles.scoreMeta}>
                {streak.todayPoints >= streak.dailyFullGoal
                  ? 'Meta cheia alcançada'
                  : streak.todayPoints >= streak.dailyFloor
                  ? `Faltam ${streak.dailyFullGoal - streak.todayPoints} pts p/ completo`
                  : `Faltam ${pointsRemaining} pt(s) p/ piso (${streak.dailyFloor})`}
              </span>
            </div>

            <ProgressBar
              value={streak.todayPoints}
              max={streak.dailyFullGoal}
              markerValue={streak.dailyFloor}
              label="Pontos da bateria do dia"
            />
            <div className={styles.floorLegend}>
              <span>0</span>
              <span>Piso: {streak.dailyFloor} pts</span>
              <span>Completo: {streak.dailyFullGoal} pts</span>
            </div>

            <div className={styles.metricsRow}>
              <div className={styles.metricBox}>
                <span className={styles.metricTitle}>
                  <CalendarDays size={13} strokeWidth={1.75} aria-hidden="true" />
                  Streak atual
                </span>
                <span className={styles.metricValue}>{streak.currentStreak} dias</span>
                <span className={styles.metricSub}>Recorde: {streak.longestStreak}</span>
              </div>

              <div className={styles.metricBox}>
                <span className={styles.metricTitle}>
                  <Shield size={13} strokeWidth={1.75} aria-hidden="true" />
                  Escudos
                </span>
                <span className={styles.metricValue}>
                  {streak.shields} / {streak.maxShields}
                </span>
                <span className={styles.metricSub}>
                  {streak.shields >= streak.maxShields
                    ? 'Reserva cheia'
                    : `${streak.daysTowardNextShield}/${streak.shieldEveryDays} dias p/ +1`}
                </span>
              </div>
            </div>

            <div className={styles.daysStrip} aria-label="Histórico dos últimos 7 dias">
              {streak.recentDays.map((day) => {
                const isToday = day.logicalDate === logicalToday;
                const dotClass =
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
                      className={`${styles.dayDot} ${dotClass} ${isToday ? styles.dotToday : ''}`}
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
          </div>
        </Card>

        <SectionHeader
          title="Check-in rápido"
          action={`${enabledModules.length} ativo(s)`}
        />

        {enabledModules.length === 0 ? (
          <EmptyState
            title="Nenhum módulo visível"
            description="Todos os módulos estão desativados nas configurações locais."
            action={
              <Link href="/sistema">
                <Button variant="primary">Gerenciar módulos</Button>
              </Link>
            }
          />
        ) : (
          <div className={styles.cardsList}>
            {enabledModules.map((mod) => renderModuleCard(mod.id))}
          </div>
        )}

        <SectionHeader
          title="Metas vinculadas"
          action={
            <Link href="/metas" className={styles.inlineLink}>
              Ver todas
            </Link>
          }
        />

        <Card compact>
          {frequencyGoals.length === 0 ? (
            <p className={styles.scoreMeta}>Nenhuma meta de frequência cadastrada.</p>
          ) : (
            <div className={styles.goalsSummaryList}>
              {frequencyGoals.map((item) => (
                <div key={item.goal.id} className={styles.goalItem}>
                  <div className={styles.goalItemTop}>
                    <span className={styles.goalItemTitle}>{item.goal.title}</span>
                    <span className={styles.goalItemNumbers}>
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
          )}
        </Card>
      </div>
    </>
  );
}
