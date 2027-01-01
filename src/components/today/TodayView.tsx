'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Shield } from 'lucide-react';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { getEnabledModules, MODULE_MAP } from '@/core/moduleRegistry';
import { formatLogicalDatePtBr, formatShortDate, getCurrentTurn } from '@/core/time';
import { formatSaoPauloHhmm, getActiveTimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { computeGoalProgress } from '@/modules/goals/logic';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import styles from './TodayView.module.scss';

export function TodayView() {
  const {
    state,
    hydrated,
    logicalToday,
    realClock,
    streak: localStreak,
    completeAvencaTurn,
    toggleInaraTask,
    simulateLayersLesson,
  } = useHub();
  const {
    timeWindows,
    sendCheckin,
    completedModuleTodayMap,
    progressData,
    notifyDataChanged,
    refreshProgress,
    showUndoToast,
  } = useSession();

  const streak = progressData?.streak ?? localStreak;

  const [collapsed, setCollapsed] = useState(false);
  const [selectedWindowId, setSelectedWindowId] = useState<string>('auto');

  useEffect(() => {
    const onScroll = () => {
      setCollapsed(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const activeWindows = useMemo(
    () =>
      timeWindows
        .filter((w) => w.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [timeWindows]
  );

  const detectedWindow = useMemo(
    () => getActiveTimeWindow(activeWindows, formatSaoPauloHhmm(new Date())),
    [activeWindows]
  );

  const currentWindow =
    selectedWindowId === 'all'
      ? null
      : selectedWindowId === 'auto'
      ? detectedWindow
      : activeWindows.find((w) => w.id === selectedWindowId) ?? detectedWindow;

  const enabledModules = useMemo(
    () => getEnabledModules(state.settings.enabledModules),
    [state.settings.enabledModules]
  );

  const visibleModules = useMemo(() => {
    if (selectedWindowId === 'all' || !currentWindow) return enabledModules;
    const set = new Set<string>(currentWindow.moduleIds);
    const filtered = enabledModules.filter((m) => set.has(m.id));
    return filtered.length > 0 ? filtered : enabledModules;
  }, [enabledModules, currentWindow, selectedWindowId]);

  const dateSubtitle = hydrated
    ? formatLogicalDatePtBr(progressData?.logicalToday ?? logicalToday)
    : 'Carregando dia lógico...';

  const goalsSnapshot = useMemo(() => {
    if (progressData) {
      return progressData.activeGoals.slice(0, 3).map((g) => ({
        id: g.id,
        title: g.title,
        current: g.currentValue,
        target: g.targetValue,
        unit: g.unit,
      }));
    }
    return state.goals
      .map((g) => computeGoalProgress(g, state.events, logicalToday))
      .slice(0, 3)
      .map((item) => ({
        id: item.goal.id,
        title: item.goal.title,
        current: item.current,
        target: item.target,
        unit: item.goal.unit,
      }));
  }, [progressData, state.goals, state.events, logicalToday]);

  const floorStatusLabel =
    streak.todayPoints >= streak.dailyFullGoal
      ? 'Dia completo'
      : streak.todayPoints >= streak.dailyFloor
      ? 'Piso atingido'
      : null;

  async function handleQuickRowAction(moduleId: ModuleId) {
    const turn = getCurrentTurn();
    const weight = state.settings.moduleWeights[moduleId] ?? 0;
    const businessDate = progressData?.logicalToday ?? logicalToday;

    switch (moduleId) {
      case 'academia':
        try {
          const res = await fetch('/api/academia/workouts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              businessDate,
              sessionSlot: turn === 'manha' ? 'manha' : 'noite',
              splitLabel: 'Superiores',
            }),
          });
          const json = (await res.json()) as {
            ok: boolean;
            eventId?: string;
            clientEventId?: string;
          };
          if (res.ok && json.ok) {
            if (json.clientEventId || json.eventId) {
              showUndoToast({
                clientEventId: json.clientEventId ?? json.eventId!,
                label: 'Treino registrado (Superiores)',
                moduleId: 'academia',
                queued: false,
              });
            }
            notifyDataChanged();
            void refreshProgress();
            return;
          }
        } catch {
          // Offline fallback below
        }
        await sendCheckin({
          moduleId,
          label: 'Treino registrado',
          points: weight,
          logicalDate: businessDate,
        });
        break;
      case 'leitura': {
        const activeBookId = progressData?.todayModulesSummary.leitura.activeBookId;
        if (activeBookId) {
          try {
            const res = await fetch('/api/leitura/sessions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                bookId: activeBookId,
                mode: 'pages_read',
                value: 15,
                businessDate,
              }),
            });
            const json = (await res.json()) as {
              ok: boolean;
              eventId?: string;
              clientEventId?: string;
            };
            if (res.ok && json.ok) {
              if (json.clientEventId || json.eventId) {
                showUndoToast({
                  clientEventId: json.clientEventId ?? json.eventId!,
                  label: 'Leitura (+15 págs)',
                  moduleId: 'leitura',
                  queued: false,
                });
              }
              notifyDataChanged();
              void refreshProgress();
              return;
            }
          } catch {
            // Offline fallback below
          }
        }
        await sendCheckin({
          moduleId,
          label: 'Leitura (+15 págs)',
          points: weight,
          logicalDate: businessDate,
        });
        break;
      }
      case 'avenca':
        completeAvencaTurn(turn);
        await sendCheckin({
          moduleId,
          label: `Avenca (${turn === 'manha' ? 'Manhã' : 'Noite'})`,
          points: weight,
          logicalDate: businessDate,
        });
        break;
      case 'companero':
        try {
          const res = await fetch('/api/companero/logs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              logType: 'water',
              waterMl: 250,
              businessDate,
            }),
          });
          const json = (await res.json()) as {
            ok: boolean;
            eventId?: string;
            clientEventId?: string;
          };
          if (res.ok && json.ok) {
            if (json.clientEventId || json.eventId) {
              showUndoToast({
                clientEventId: json.clientEventId ?? json.eventId!,
                label: '+250 ml água',
                moduleId: 'companero',
                queued: false,
              });
            }
            notifyDataChanged();
            void refreshProgress();
            return;
          }
        } catch {
          // Offline fallback below
        }
        await sendCheckin({
          moduleId,
          label: '+250 ml água',
          points: weight,
          logicalDate: businessDate,
        });
        break;
      case 'inara': {
        const pending = state.inaraTasks.find((t) => !t.completed);
        if (pending) {
          toggleInaraTask(pending.id);
          await sendCheckin({
            moduleId,
            label: pending.title,
            points: weight,
            scope: 'household',
            logicalDate: businessDate,
            payload: { taskId: pending.id, label: pending.title },
          });
        }
        break;
      }
      case 'layers':
        simulateLayersLesson('Aula concluída (simulada)', 30);
        await sendCheckin({
          moduleId,
          label: 'Aula Layers (simulada)',
          points: weight,
          logicalDate: businessDate,
        });
        break;
      case 'financas':
        break;
    }
  }

  function getRowSummary(moduleId: ModuleId): string {
    const live = progressData?.todayModulesSummary;
    switch (moduleId) {
      case 'academia': {
        if (live) {
          const parts: string[] = [];
          if (live.academia.creatineDone) parts.push('Creatina ok');
          if (live.academia.workoutsCount > 0) {
            parts.push(
              `${live.academia.workoutsCount} treino(s)${live.academia.latestSplit ? ` (${live.academia.latestSplit})` : ''}`
            );
          }
          if (parts.length > 0) return parts.join(' · ');
          return `${live.academia.weeklyCount} sessão(ões) na semana`;
        }
        const wk = state.workouts.find((w) => w.logicalDate === logicalToday);
        return wk ? `${wk.type} · ${wk.turn}` : 'Sem check-in hoje';
      }
      case 'leitura': {
        if (live) {
          if (live.leitura.activeBookTitle) {
            const pageInfo = live.leitura.activeBookTotalPages
              ? `${live.leitura.activeBookCurrentPage}/${live.leitura.activeBookTotalPages}`
              : `${live.leitura.activeBookCurrentPage} págs`;
            const todayInfo = live.leitura.pagesToday > 0 ? ` · +${live.leitura.pagesToday} hoje` : '';
            return `${live.leitura.activeBookTitle} · ${pageInfo}${todayInfo}`;
          }
          return live.leitura.pagesToday > 0
            ? `+${live.leitura.pagesToday} págs hoje`
            : 'Sem livro ativo';
        }
        return 'Sem livro ativo';
      }
      case 'avenca': {
        const turn = getCurrentTurn();
        const steps = state.avencaSteps.filter((s) => s.turn === turn);
        const checked = state.avencaDays[logicalToday]?.checkedStepIds ?? [];
        const done = steps.filter((s) => checked.includes(s.id)).length;
        return `${turn === 'manha' ? 'Manhã' : 'Noite'}: ${done}/${steps.length} passos`;
      }
      case 'companero': {
        if (live) {
          return `${live.companero.totalKcal}/${live.companero.dailyKcalBase} kcal · ${live.companero.totalWaterMl} ml`;
        }
        const count = state.meals.filter((m) => m.logicalDate === logicalToday).length;
        return count > 0 ? `${count} refeição(ões) hoje` : 'Sem refeição hoje';
      }
      case 'inara': {
        const pending = state.inaraTasks.filter((t) => !t.completed).length;
        return pending > 0 ? `${pending} tarefa(s) pendente(s)` : 'Tudo em dia';
      }
      case 'layers': {
        const count = state.layersLogs.filter((l) => l.logicalDate === logicalToday).length;
        return count > 0 ? `${count} aula(s) hoje (ponte)` : 'Ponte externa simulada';
      }
      case 'financas':
        return 'Preview · Fase 3';
    }
  }

  return (
    <>
      <PageHeader title="Hub" subtitle={dateSubtitle} />

      <div className={`${styles.streakSticky} ${collapsed ? styles.streakCollapsed : ''}`}>
        <div className={styles.streakLine}>
          <div className={styles.streakSummary}>
            <span>
              {streak.todayPoints}/{streak.dailyFullGoal} pts
            </span>
            <span className={styles.sep}>•</span>
            <span>{streak.currentStreak} dias</span>
            <span className={styles.sep}>•</span>
            <span className={styles.shieldInline}>
              <Shield size={13} strokeWidth={1.75} aria-hidden="true" />
              {streak.shields} {streak.shields === 1 ? 'escudo' : 'escudos'}
            </span>
            {floorStatusLabel ? (
              <span className={styles.statusPill}>{floorStatusLabel}</span>
            ) : null}
          </div>
          {!collapsed ? (
            <Link href="/progresso" className={styles.streakDetail}>
              Ver 7 dias
            </Link>
          ) : null}
        </div>
        <div className={styles.streakBarWrap}>
          <ProgressBar
            value={streak.todayPoints}
            max={streak.dailyFullGoal}
            markerValue={streak.dailyFloor}
            thin
            label="Progresso da ofensiva de hoje"
          />
        </div>
      </div>

      <div className={styles.page}>
        {hydrated && realClock.isLateNightWindow && state.settings.simulatedDayOffset === 0 ? (
          <p className={styles.notice}>
            {realClock.timeLabel} (SP) — antes das 04:00, check-ins contam para{' '}
            {formatShortDate(logicalToday)}.
          </p>
        ) : null}

        <div className={styles.layoutGrid}>
          <div className={styles.mainCol}>
            <div className={styles.windowStrip} role="tablist" aria-label="Janela de horário">
              {activeWindows.map((win) => {
                const active = selectedWindowId !== 'all' && currentWindow?.id === win.id;
                return (
                  <button
                    key={win.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`${styles.windowChip} ${active ? styles.windowChipActive : ''}`}
                    onClick={() => setSelectedWindowId(win.id)}
                  >
                    <span>{win.name}</span>
                    <span className={styles.windowChipTime}>
                      {win.startHhmm}–{win.endHhmm}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={selectedWindowId === 'all'}
                className={`${styles.windowChip} ${selectedWindowId === 'all' ? styles.windowChipActive : ''}`}
                onClick={() => setSelectedWindowId('all')}
              >
                Todas
              </button>
            </div>

            <SectionHeader
              title={
                selectedWindowId === 'all' || !currentWindow
                  ? 'Todos os módulos'
                  : `Janela · ${currentWindow.name}`
              }
              action={
                <Link href="/ajustes/janelas" className={styles.inlineLink}>
                  Editar janelas
                </Link>
              }
            />

            {visibleModules.length === 0 ? (
              <EmptyState
                title="Nenhum módulo nesta janela"
                description="Ajuste os módulos em Ajustes > Janelas de Horário ou toque em Todas."
              />
            ) : (
              <div className={styles.rowsCard}>
                {visibleModules.map((mod) => {
                  const def = MODULE_MAP[mod.id];
                  const weight = state.settings.moduleWeights[mod.id] ?? 0;
                  const pts = streak.todayByModule[mod.id] ?? 0;
                  const completedByScore = mod.countsForStreak && weight > 0 && pts >= weight;
                  const completedByAction = Boolean(completedModuleTodayMap[mod.id]);
                  const isDone = completedByScore || completedByAction;

                  return (
                    <div key={mod.id} className={`${styles.row} ${isDone ? styles.rowDone : ''}`}>
                      <Link href={def.route} className={styles.rowLink}>
                        <span className={styles.iconBox}>
                          <ModuleIcon id={mod.id} />
                        </span>
                        <span className={styles.rowCopy}>
                          <span className={styles.rowTitle}>{def.shortName}</span>
                          <span className={styles.rowMeta}>{getRowSummary(mod.id)}</span>
                        </span>
                      </Link>

                      {mod.id === 'financas' ? (
                        <Link href={def.route} className={styles.actionBtn}>
                          Abrir
                        </Link>
                      ) : isDone ? (
                        <button
                          type="button"
                          className={`${styles.actionBtn} ${styles.actionBtnDone}`}
                          disabled
                          aria-label={`${def.shortName} registrado hoje`}
                        >
                          <Check size={14} strokeWidth={2.25} aria-hidden="true" />
                          <span>Feito</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => void handleQuickRowAction(mod.id)}
                        >
                          {weight > 0 ? `+${weight} pt` : 'Marcar'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className={styles.footerLinks}>
              <Link href="/apps" className={styles.inlineLink}>
                Abrir diretório Apps
              </Link>
              <Link href="/metas" className={styles.inlineLink}>
                Ver metas
              </Link>
            </div>
          </div>

          <aside className={styles.sideCol} aria-label="Resumo do dia">
            <div className={styles.summaryCard}>
              <div className={styles.summaryHeader}>
                <h2 className={styles.summaryTitle}>Resumo do dia</h2>
                {floorStatusLabel ? (
                  <span className={styles.statusPill}>{floorStatusLabel}</span>
                ) : (
                  <span className={styles.summaryBoxSub}>
                    Piso: {streak.dailyFloor} pts
                  </span>
                )}
              </div>

              <div className={styles.summaryMetrics}>
                <div className={styles.summaryBox}>
                  <span className={styles.summaryBoxLabel}>Ofensiva</span>
                  <span className={styles.summaryBoxValue}>{streak.currentStreak} dias</span>
                  <span className={styles.summaryBoxSub}>
                    Recorde: {streak.longestStreak}
                  </span>
                </div>
                <div className={styles.summaryBox}>
                  <span className={styles.summaryBoxLabel}>Escudos</span>
                  <span className={styles.summaryBoxValue}>
                    {streak.shields}/{streak.maxShields}
                  </span>
                  <span className={styles.summaryBoxSub}>
                    {streak.shields >= streak.maxShields
                      ? 'Reserva cheia'
                      : `${streak.daysTowardNextShield}/${streak.shieldEveryDays} p/ +1`}
                  </span>
                </div>
              </div>

              {detectedWindow ? (
                <>
                  <hr className={styles.summaryDivider} />
                  <div className={styles.summaryBlock}>
                    <span className={styles.summaryBoxLabel}>Janela ativa agora</span>
                    <span className={styles.summaryTitle}>
                      {detectedWindow.name} · {detectedWindow.startHhmm}–{detectedWindow.endHhmm}
                    </span>
                  </div>
                </>
              ) : null}

              {goalsSnapshot.length > 0 ? (
                <>
                  <hr className={styles.summaryDivider} />
                  <div className={styles.summaryBlock}>
                    <span className={styles.summaryBoxLabel}>Metas vinculadas</span>
                    {goalsSnapshot.map((item) => (
                      <div key={item.id} className={styles.summaryGoalRow}>
                        <div className={styles.summaryGoalTop}>
                          <span>{item.title}</span>
                          <span className={styles.summaryGoalNums}>
                            {item.current}/{item.target} {item.unit}
                          </span>
                        </div>
                        <ProgressBar
                          value={item.current}
                          max={item.target}
                          thin
                          label={item.title}
                        />
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              <hr className={styles.summaryDivider} />
              <div className={styles.summaryLinks}>
                <Link href="/apps" className={styles.inlineLink}>
                  Diretório Apps
                </Link>
                <Link href="/metas" className={styles.inlineLink}>
                  Metas
                </Link>
                <Link href="/ajustes/janelas" className={styles.inlineLink}>
                  Janelas
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
