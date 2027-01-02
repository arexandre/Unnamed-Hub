'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Flame, Shield, Star } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import { getStreakModules } from '@/core/moduleRegistry';
import type { GoalModuleKey } from '@/core/sprint2/types';
import { formatShortDate, formatWeekdayInitial } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { RecentUndoSection } from '@/components/ui/RecentUndoSection';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './ProgressView.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

const GOAL_MODULE_LABELS: Record<GoalModuleKey, string> = {
  academia: 'Academia',
  leitura: 'Leitura',
  companero: 'Compañero',
  geral: 'Geral',
};

export function ProgressView() {
  const { progressData, progressLoaded, dataVersion, refreshProgress } = useSession();
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const streakModules = useMemo(() => getStreakModules(), []);

  useEffect(() => {
    void refreshProgress();
  }, [dataVersion, refreshProgress]);

  const streak = progressData?.streak;
  const logicalToday = progressData?.logicalToday ?? '';
  const firstEventDate = progressData?.firstEventDate ?? null;
  const activeDays = useMemo(() => {
    if (!progressData) return [];
    return range === '7d' ? progressData.days7 : progressData.days30;
  }, [progressData, range]);

  const chartMeta = useMemo(() => {
    const maxPts = Math.max(
      streak?.dailyFullGoal ?? 7,
      ...activeDays.map((d) => d.points),
      1
    );
    const width = range === '7d' ? 320 : 420;
    const height = 104;
    const padX = 10;
    const padTop = 10;
    const padBottom = 18;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const floorVal = streak?.dailyFloor ?? 4;
    const floorY = padTop + (1 - Math.min(1, floorVal / maxPts)) * innerH;
    const count = Math.max(1, activeDays.length);
    const slotW = innerW / count;
    const barW = Math.max(4, Math.min(range === '7d' ? 28 : 9, slotW * 0.68));
    return { maxPts, width, height, padX, padTop, innerW, innerH, floorY, slotW, barW };
  }, [activeDays, range, streak?.dailyFloor, streak?.dailyFullGoal]);

  if (!progressLoaded && !progressData) {
    return (
      <>
        <PageHeader title="Progresso" subtitle="Sua constância, histórico e evolução" />
        <div className={styles.page}>
          <HubLoadingScreen
            variant="panel"
            label="Carregando progresso..."
            onRetry={() => void refreshProgress()}
          />
        </div>
      </>
    );
  }

  if (!progressData || !streak) {
    return (
      <>
        <PageHeader title="Progresso" subtitle="Sua constância, histórico e evolução" />
        <div className={styles.page}>
          <EmptyState
            title="Sem dados de progresso no momento"
            description="Verifique sua conexão e tente novamente."
          />
        </div>
      </>
    );
  }

  const todayStatusLabel =
    streak.todayStatus === 'completed'
      ? 'Dia completo'
      : streak.todayStatus === 'qualified'
      ? 'Piso atingido'
      : streak.todayStatus === 'shielded'
      ? 'Escudo ativo'
      : 'Em andamento';

  return (
    <>
      <PageHeader title="Progresso" subtitle="Sua constância, histórico e evolução" />

      <div className={styles.page}>
        <Card>
          <div className={styles.sectionCard}>
            <div className={styles.heroTop}>
              <div>
                <p className={styles.metricLabel}>Pontuação de hoje</p>
                <p className={styles.scoreMain}>
                  {streak.todayPoints}{' '}
                  <span className={styles.scoreDenom}>/ {streak.dailyFullGoal} pts</span>
                </p>
              </div>
              <span
                className={`${styles.statusPill} ${
                  streak.todayStatus === 'completed'
                    ? styles.pillPrimary
                    : streak.todayStatus === 'qualified' || streak.todayStatus === 'shielded'
                    ? styles.pillAccent
                    : ''
                }`}
              >
                {todayStatusLabel}
              </span>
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
                  <Flame size={13} strokeWidth={1.75} aria-hidden="true" />
                  Ofensiva atual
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

              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>
                  <CalendarDays size={13} strokeWidth={1.75} aria-hidden="true" />
                  Piso mínimo
                </span>
                <span className={styles.metricValue}>{streak.dailyFloor} pts</span>
                <span className={styles.metricSub}>Virada às 04:00 BRT</span>
              </div>

              <div className={styles.metricBox}>
                <span className={styles.metricLabel}>
                  <Star size={13} strokeWidth={1.75} aria-hidden="true" />
                  Dias Estrela
                </span>
                <span className={styles.metricValue}>
                  {progressData.bonusProgress?.idealDaysTotal ?? progressData.weeklySummary.completedDays}
                </span>
                <span className={styles.metricSub}>
                  Média ideal: {progressData.streakRules?.idealPoints ?? streak.dailyFullGoal} pts
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <Link href="/ajustes/ofensiva" className={styles.metricSub}>
                Ajustar piso &amp; bônus →
              </Link>
              <Link href="/ajustes/regras" className={styles.metricSub}>
                Regras dos módulos →
              </Link>
            </div>
          </div>
        </Card>

        {progressData.bonusProgress?.customRewardEnabled ? (
          <Card compact>
            <div className={styles.sectionCard}>
              <div className={styles.heroTop}>
                <div>
                  <p className={styles.metricLabel}>Recompensa pessoal</p>
                  <p className={styles.metricValue}>
                    {progressData.bonusProgress.customRewardTitle || 'Recompensa configurada'}
                  </p>
                </div>
                <span className={styles.statusPill}>
                  {progressData.bonusProgress.customRewardAvailableDays}/
                  {progressData.bonusProgress.customRewardTargetDays} ★
                </span>
              </div>
              <ProgressBar
                value={progressData.bonusProgress.customRewardAvailableDays}
                max={progressData.bonusProgress.customRewardTargetDays}
                thin
                label="Progresso da recompensa pessoal"
              />
              {progressData.bonusProgress.customRewardCanRedeem ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    void fetch('/api/rules/redeem-reward', { method: 'POST' }).then(() => {
                      void refreshProgress();
                    });
                  }}
                >
                  Resgatar recompensa
                </Button>
              ) : (
                <p className={styles.metricSub}>
                  Resgatadas até agora: {progressData.bonusProgress.customRewardRedeemedCount}x
                </p>
              )}
            </div>
          </Card>
        ) : null}

        <div className={styles.grid}>
          <div className={styles.column}>
            <div className={styles.block}>
              <SectionHeader
                title={range === '7d' ? 'Histórico de 7 dias' : 'Histórico de 30 dias'}
                action={
                  <div className={styles.toggleGroup} role="tablist" aria-label="Período">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={range === '7d'}
                      className={`${styles.toggleBtn} ${range === '7d' ? styles.toggleActive : ''}`}
                      onClick={() => setRange('7d')}
                    >
                      7d
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={range === '30d'}
                      className={`${styles.toggleBtn} ${range === '30d' ? styles.toggleActive : ''}`}
                      onClick={() => setRange('30d')}
                    >
                      30d
                    </button>
                  </div>
                }
              />

              <Card compact>
                <div className={styles.sectionCard}>
                  <div
                    className={range === '7d' ? styles.daysStrip : styles.calendar30}
                    aria-label={range === '7d' ? 'Grade de 7 dias' : 'Grade de 30 dias'}
                  >
                    {activeDays.map((day) => {
                      const isToday = day.logicalDate === logicalToday;
                      const beforeStart =
                        firstEventDate !== null && day.logicalDate < firstEventDate;
                      const cls = beforeStart
                        ? styles.dotNeutral
                        : day.status === 'completed'
                        ? styles.dotCompleted
                        : day.status === 'qualified'
                        ? styles.dotQualified
                        : day.status === 'shielded'
                        ? styles.dotShielded
                        : day.status === 'missed'
                        ? styles.dotMissed
                        : styles.dotNeutral;

                      const labelText =
                        range === '7d'
                          ? isToday
                            ? 'Hoje'
                            : formatWeekdayInitial(day.logicalDate)
                          : day.logicalDate.slice(8, 10);

                      return (
                        <div key={day.logicalDate} className={styles.dayCell}>
                          <span
                            className={`${range === '7d' ? styles.dayDot : styles.dayDotSmall} ${cls} ${
                              isToday ? styles.dotToday : ''
                            }`}
                            title={`${formatShortDate(day.logicalDate)}: ${day.points} pts (${
                              beforeStart
                                ? 'sem histórico'
                                : day.protectedByTimeOff
                                ? 'Protegido (Férias/Folga — sem gastar escudo)'
                                : day.status
                            })`}
                          >
                            {beforeStart
                              ? '·'
                              : day.protectedByTimeOff
                              ? 'F'
                              : day.status === 'shielded'
                              ? 'E'
                              : day.points}
                          </span>
                          <span className={styles.dayLabel}>{labelText}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className={styles.chartWrap}>
                    <svg
                      viewBox={`0 0 ${chartMeta.width} ${chartMeta.height}`}
                      className={styles.chartSvg}
                      role="img"
                      aria-label={`Gráfico de pontos diários (${range})`}
                    >
                      <line
                        x1={chartMeta.padX}
                        x2={chartMeta.width - chartMeta.padX}
                        y1={chartMeta.floorY}
                        y2={chartMeta.floorY}
                        className={styles.floorLine}
                      />
                      {activeDays.map((day, idx) => {
                        const x =
                          chartMeta.padX +
                          idx * chartMeta.slotW +
                          (chartMeta.slotW - chartMeta.barW) / 2;
                        const ratio = Math.min(1, day.points / chartMeta.maxPts);
                        const barH = Math.max(day.points > 0 ? 4 : 2, ratio * chartMeta.innerH);
                        const y = chartMeta.padTop + chartMeta.innerH - barH;
                        const barCls =
                          day.status === 'completed'
                            ? styles.barCompleted
                            : day.status === 'qualified'
                            ? styles.barQualified
                            : day.status === 'shielded'
                            ? styles.barShielded
                            : styles.barNeutral;
                        return (
                          <rect
                            key={day.logicalDate}
                            x={x}
                            y={y}
                            width={chartMeta.barW}
                            height={barH}
                            rx={3}
                            className={barCls}
                          >
                            <title>
                              {formatShortDate(day.logicalDate)}: {day.points} pts
                            </title>
                          </rect>
                        );
                      })}
                      <text
                        x={chartMeta.width - chartMeta.padX}
                        y={Math.max(10, chartMeta.floorY - 4)}
                        textAnchor="end"
                        className={styles.floorLabel}
                      >
                        Piso {streak.dailyFloor}
                      </text>
                    </svg>
                  </div>

                  <div className={styles.legend}>
                    <span className={styles.legendItem}>
                      <span className={`${styles.legendSwatch} ${styles.dotCompleted}`} />
                      Completo
                    </span>
                    <span className={styles.legendItem}>
                      <span className={`${styles.legendSwatch} ${styles.dotQualified}`} />
                      Piso
                    </span>
                    <span className={styles.legendItem}>
                      <span className={`${styles.legendSwatch} ${styles.dotShielded}`} />
                      Escudo
                    </span>
                    <span className={styles.legendItem}>
                      <span className={`${styles.legendSwatch} ${styles.dotMissed}`} />
                      Falha
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className={styles.column}>
            <div className={styles.block}>
              <SectionHeader title="Bateria por módulo" />
              <Card compact>
                <div className={styles.breakdownList}>
                  {streakModules.map((mod) => {
                    const max = Math.max(1, mod.defaultWeight);
                    const val = streak.todayByModule[mod.id] ?? 0;
                    const stat7d = progressData.moduleTotals7d[mod.id];
                    return (
                      <Link key={mod.id} href={mod.route} className={styles.breakdownLink}>
                        <div className={styles.breakdownRow}>
                          <span className={styles.breakdownName}>{mod.shortName}</span>
                          <ProgressBar
                            value={val}
                            max={max}
                            thin
                            label={`${mod.shortName}: ${val} de ${max} pontos hoje`}
                          />
                          <span className={styles.breakdownVal}>
                            {val}/{max} pt
                          </span>
                        </div>
                        <span className={styles.breakdownSub}>
                          7d: {stat7d?.activeDays ?? 0} dia(s) · {stat7d?.points ?? 0} pts
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </Card>
            </div>

            <div className={styles.block}>
              <SectionHeader
                title="Metas ativas"
                action={
                  <Link href="/metas" className={styles.inlineLink}>
                    Gerenciar metas
                  </Link>
                }
              />
              {progressData.activeGoals.length === 0 ? (
                <Card compact>
                  <p className={styles.metricSub}>
                    Nenhuma meta ativa ainda.{' '}
                    <Link href="/metas" className={styles.inlineLink}>
                      Criar primeira meta
                    </Link>
                  </p>
                </Card>
              ) : (
                <Card compact>
                  <div className={styles.sectionCard}>
                    {progressData.activeGoals.map((goal) => (
                      <Link key={goal.id} href="/metas" className={styles.goalItem}>
                        <div className={styles.goalTop}>
                          <span className={styles.goalTitle}>{goal.title}</span>
                          <span className={styles.goalNums}>
                            {goal.currentValue}/{goal.targetValue} {goal.unit}
                          </span>
                        </div>
                        <ProgressBar
                          value={goal.currentValue}
                          max={goal.targetValue}
                          thin
                          label={goal.title}
                        />
                        <span className={styles.metricSub}>
                          {GOAL_MODULE_LABELS[goal.moduleKey]}
                          {goal.deadlineDate ? ` · prazo ${formatShortDate(goal.deadlineDate)}` : ''}
                        </span>
                      </Link>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>
        </div>

        <RecentUndoSection title="Ações de hoje (Desfazer)" />
      </div>
    </>
  );
}
