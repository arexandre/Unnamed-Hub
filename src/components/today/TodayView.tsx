'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Check, Shield } from 'lucide-react';
import { useAppearance } from '@/core/AppearanceProvider';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { formatDynamicGreeting } from '@/core/appearance/googleFonts';
import { getEnabledModules, MODULE_MAP } from '@/core/moduleRegistry';
import { getAreaLabel } from '@/core/sprint3/inara';
import { detectAvencaShift } from '@/core/sprint4/avenca';
import { formatLogicalDatePtBr, formatShortDate, getCurrentTurn } from '@/core/time';
import { formatSaoPauloHhmm, getActiveTimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';
import { computeGoalProgress } from '@/modules/goals/logic';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { PageHeader } from '@/components/shell/PageHeader';
import { BrandMark } from '@/components/ui/BrandMark';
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
    simulateLayersLesson,
  } = useHub();
  const {
    authUser,
    timeWindows,
    sendCheckin,
    completedModuleTodayMap,
    progressData,
    notifyDataChanged,
    refreshProgress,
    showUndoToast,
  } = useSession();

  const { effectiveAppearance } = useAppearance();
  const streak = progressData?.streak ?? localStreak;
  const canUseHousehold = authUser?.inHousehold === true || authUser?.role === 'admin';
  const greetingTitle =
    formatDynamicGreeting({
      displayName: authUser?.displayName ?? '',
      greetingName: effectiveAppearance.greetingName,
      greetingEnabled: effectiveAppearance.greetingEnabled,
    }) ?? 'Hub';
  const monogramChar = (effectiveAppearance.greetingName || authUser?.displayName || 'H').charAt(0);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [compactVisible, setCompactVisible] = useState(false);
  const [selectedWindowId, setSelectedWindowId] = useState<string>('auto');

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setCompactVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0, rootMargin: '-4px 0px 0px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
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
    : 'Carregando dia...';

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

  const inaraSummary = progressData?.todayModulesSummary.inara;

  async function handleCompleteInaraTask(taskId: string, title: string) {
    try {
      const res = await fetch(`/api/inara/tasks/${encodeURIComponent(taskId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done' }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        eventId?: string | null;
        clientEventId?: string | null;
      };
      if (res.ok && json.ok) {
        if (json.clientEventId || json.eventId) {
          showUndoToast({
            clientEventId: json.clientEventId ?? json.eventId!,
            label: title,
            moduleId: 'inara',
            queued: false,
          });
        }
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      // ignore transient error
    }
  }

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
      case 'avenca': {
        const avShift = detectAvencaShift(new Date());
        const avLabel = `Avenca · ${avShift === 'manha' ? 'Manhã' : 'Noite'}`;
        try {
          const res = await fetch('/api/avenca/logs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              businessDate,
              shift: avShift,
              completedStepIds: [],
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
                label: avLabel,
                moduleId: 'avenca',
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
        completeAvencaTurn(avShift);
        await sendCheckin({
          moduleId,
          label: avLabel,
          points: weight,
          logicalDate: businessDate,
        });
        break;
      }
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
        const nextTask = inaraSummary?.todayTasks[0];
        if (nextTask) {
          await handleCompleteInaraTask(nextTask.id, nextTask.title);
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
        return 'Sem check-in hoje';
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
        const av = progressData?.todayModulesSummary.avenca;
        if (av) {
          const isNight = av.currentShift === 'noite';
          const done = isNight ? av.noiteDone : av.manhaDone;
          const total = isNight ? av.noiteStepsTotal : av.manhaStepsTotal;
          const shiftName = isNight ? 'Noite' : 'Manhã';
          if (done) return `${shiftName} concluída`;
          if (total > 0) return `${shiftName}: ${total} etapa(s) hoje`;
          return `Rotina · ${shiftName}`;
        }
        const turn = getCurrentTurn();
        return `Rotina · ${turn === 'manha' ? 'Manhã' : 'Noite'}`;
      }
      case 'companero': {
        if (live) {
          return `${live.companero.totalKcal}/${live.companero.dailyKcalBase} kcal · ${live.companero.totalWaterMl} ml`;
        }
        return 'Sem registros hoje';
      }
      case 'inara': {
        if (inaraSummary) {
          if (inaraSummary.overdueCount > 0) {
            return `${inaraSummary.overdueCount} atrasada(s) · ${inaraSummary.pendingCount} pendente(s)`;
          }
          return inaraSummary.pendingCount > 0
            ? `${inaraSummary.pendingCount} tarefa(s) pendente(s)`
            : 'Casa em dia';
        }
        return 'Gestão da casa';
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
      <PageHeader
        title={greetingTitle}
        subtitle={dateSubtitle}
        right={
          <Link
            href="/calendario"
            className={styles.calendarShortcut}
            aria-label="Abrir Calendário Geral"
            title="Calendário Geral"
          >
            <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.calendarShortcutLabel}>Calendário</span>
          </Link>
        }
      />

      {/* Compact sticky strip shown smoothly when expanded hero leaves viewport */}
      <div
        className={`${styles.compactSticky} ${compactVisible ? styles.compactVisible : ''}`}
        aria-hidden={!compactVisible}
      >
        <div className={styles.compactInner}>
          <div className={styles.compactMeta}>
            <span className={styles.compactStar}>
              <BrandMark icon={effectiveAppearance.brandIcon} monogramChar={monogramChar} size={14} />
              {streak.currentStreak} dias
            </span>
            <span className={styles.sep}>•</span>
            <span>
              {streak.todayPoints}/{streak.dailyFullGoal} pts
            </span>
            <span className={styles.sep}>•</span>
            <span>
              {streak.shields} {streak.shields === 1 ? 'escudo' : 'escudos'}
            </span>
          </div>
          <Link href="/progresso" className={styles.compactLink} tabIndex={compactVisible ? 0 : -1}>
            Progresso
          </Link>
        </div>
        <ProgressBar
          value={streak.todayPoints}
          max={streak.dailyFullGoal}
          markerValue={streak.dailyFloor}
          thin
          label="Ofensiva compacta"
        />
      </div>

      <div className={styles.page}>
        {/* Expanded Streak Hero Card */}
        <section className={styles.heroCard} aria-label="Ofensiva de hoje">
          <div className={styles.heroTop}>
            <div className={styles.heroCountWrap}>
              <span className={styles.heroStar} aria-hidden="true">
                <BrandMark icon={effectiveAppearance.brandIcon} monogramChar={monogramChar} size={26} />
              </span>
              <span className={styles.heroNumber}>{streak.currentStreak}</span>
              <div className={styles.heroLabelBlock}>
                <span className={styles.heroUnit}>
                  {streak.currentStreak === 1 ? 'dia de ofensiva' : 'dias de ofensiva'}
                </span>
                <span className={styles.heroSub}>
                  Hoje: {streak.todayPoints}/{streak.dailyFullGoal} pts · piso {streak.dailyFloor}
                </span>
              </div>
            </div>

            <div className={styles.heroRight}>
              <span className={styles.shieldInline}>
                <Shield size={13} strokeWidth={1.75} aria-hidden="true" />
                {streak.shields}/{streak.maxShields}
              </span>
              {floorStatusLabel ? (
                <span className={styles.statusPill}>{floorStatusLabel}</span>
              ) : null}
            </div>
          </div>

          <ProgressBar
            value={streak.todayPoints}
            max={streak.dailyFullGoal}
            markerValue={streak.dailyFloor}
            label="Progresso da ofensiva de hoje"
          />

          <div className={styles.heroFooter}>
            <span className={styles.heroSub}>Recorde: {streak.longestStreak} dias</span>
            <Link href="/progresso" className={styles.inlineLink}>
              Ver histórico completo
            </Link>
          </div>
        </section>

        {/* Sentinel observed by IntersectionObserver to toggle compact sticky bar */}
        <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />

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

                      {mod.id === 'financas' || (mod.id === 'inara' && !inaraSummary?.todayTasks.length) ? (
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

            {canUseHousehold && inaraSummary && inaraSummary.todayTasks.length > 0 ? (
              <div className={styles.inaraAgendaBlock}>
                <SectionHeader
                  title="Casa · Inara hoje"
                  action={
                    <Link href="/inara" className={styles.inlineLink}>
                      Abrir Inara
                    </Link>
                  }
                />
                <div className={styles.rowsCard}>
                  {inaraSummary.todayTasks.map((task) => {
                    const overdue = task.dueDate !== null && task.dueDate < (progressData?.logicalToday ?? logicalToday);
                    return (
                      <div key={task.id} className={styles.row}>
                        <Link href="/inara" className={styles.rowLink}>
                          <span className={styles.rowCopy}>
                            <span className={styles.rowTitle}>{task.title}</span>
                            <span className={styles.rowMeta}>
                              {getAreaLabel(task.area)}
                              {task.dueDate ? (
                                <span className={overdue ? styles.overdueInline : ''}>
                                  {' · '}
                                  {overdue ? `Atrasada (${formatShortDate(task.dueDate)})` : 'Hoje'}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </Link>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => void handleCompleteInaraTask(task.id, task.title)}
                        >
                          Concluir
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className={styles.footerLinks}>
              <Link href="/calendario" className={styles.inlineLink}>
                Calendário Geral
              </Link>
              <Link href="/apps" className={styles.inlineLink}>
                Apps
              </Link>
              <Link href="/metas" className={styles.inlineLink}>
                Metas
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
                <Link href="/calendario" className={styles.inlineLink}>
                  Calendário
                </Link>
                <Link href="/apps" className={styles.inlineLink}>
                  Apps
                </Link>
                <Link href="/metas" className={styles.inlineLink}>
                  Metas
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
