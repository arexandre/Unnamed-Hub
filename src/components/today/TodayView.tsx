'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { useAppearance } from '@/core/AppearanceProvider';
import { useHub } from '@/core/HubProvider';
import { useSession } from '@/core/SessionProvider';
import { formatDynamicGreeting } from '@/core/appearance/googleFonts';
import {
  HOME_HIDE_CUTOFF_CACHE_KEY,
  HOME_HIDE_CUTOFF_SETTING_KEY,
  HOME_QUICK_SHORTCUTS_SETTING_KEY,
  parseAndSanitizeQuickShortcuts,
  toEventModuleId,
  type HomeQuickShortcut,
} from '@/core/home/quickShortcuts';
import { resolveNowBanner, type ExpectedDayItem } from '@/core/rules/moduleRules';
import { formatLogicalDatePtBr, formatShortDate } from '@/core/time';
import { formatSaoPauloHhmm } from '@/core/timeWindows';
import {
  HUB_MODULE_MAP,
  type HubModuleRegistryEntry,
} from '@/core/modules/registry';
import { ModuleIcon } from '@/components/shell/moduleIcons';
import { ModuleQuickMenuSheet } from '@/components/shell/ModuleQuickMenuSheet';
import { PageHeader } from '@/components/shell/PageHeader';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { RecentUndoSection } from '@/components/ui/RecentUndoSection';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { QuickShortcutsSheet, ShortcutIcon } from './QuickShortcutsSheet';
import styles from './TodayView.module.scss';

export function TodayView() {
  const { state, hydrated, logicalToday, realClock, streak: localStreak } = useHub();
  const {
    authUser,
    isModuleAllowed,
    progressData,
    settingsValues,
    saveUserSetting,
    notifyDataChanged,
    refreshProgress,
    showUndoToast,
    sendCheckin,
  } = useSession();
  const { effectiveAppearance } = useAppearance();

  const streak = progressData?.streak ?? localStreak;
  const dayEval = progressData?.dayEvaluation;
  const bonus = progressData?.bonusProgress;
  const businessDate = progressData?.logicalToday ?? logicalToday;
  const greetingTitle =
    formatDynamicGreeting({
      displayName: authUser?.displayName ?? '',
      greetingName: effectiveAppearance.greetingName,
      greetingEnabled: effectiveAppearance.greetingEnabled,
    }) ?? 'Hub';
  const monogramChar = (effectiveAppearance.greetingName || authUser?.displayName || 'H').charAt(0);
  const dateSubtitle = formatLogicalDatePtBr(businessDate);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [compactVisible, setCompactVisible] = useState(false);
  const [railExpanded, setRailExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [quickModuleSheet, setQuickModuleSheet] = useState<HubModuleRegistryEntry | null>(null);
  const [shortcutsSheetOpen, setShortcutsSheetOpen] = useState(false);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [hideCutoffCached, setHideCutoffCached] = useState(false);

  useEffect(() => {
    try {
      setHideCutoffCached(window.localStorage.getItem(HOME_HIDE_CUTOFF_CACHE_KEY) === '1');
    } catch {
      // Ignore storage failures.
    }
  }, []);

  useEffect(() => {
    if (settingsValues[HOME_HIDE_CUTOFF_SETTING_KEY] === false) {
      setHideCutoffCached(false);
      try {
        window.localStorage.removeItem(HOME_HIDE_CUTOFF_CACHE_KEY);
      } catch {
        // Ignore storage failures.
      }
    } else if (settingsValues[HOME_HIDE_CUTOFF_SETTING_KEY] === true) {
      setHideCutoffCached(true);
    }
  }, [settingsValues]);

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

  const currentHhmm = useMemo(() => formatSaoPauloHhmm(new Date()), [progressData?.logicalToday]);

  const allowedExpected = useMemo(() => {
    if (!dayEval) return [] as ExpectedDayItem[];
    return dayEval.expectedItems.filter((item) => isModuleAllowed(item.moduleKey));
  }, [dayEval, isModuleAllowed]);

  const nowBanner = useMemo(() => {
    if (!dayEval) return null;
    return resolveNowBanner({
      expectedItems: allowedExpected,
      currentHhmm,
      dayStatus: dayEval.status,
      availability: progressData?.currentAvailability ?? null,
    });
  }, [dayEval, allowedExpected, currentHhmm, progressData?.currentAvailability]);

  const pendingBannerItems = useMemo(() => {
    const pending = allowedExpected.filter((item) => !item.done);
    if (nowBanner?.item && !nowBanner.item.done) {
      const rest = pending.filter((item) => item.id !== nowBanner.item!.id);
      return [nowBanner.item, ...rest];
    }
    return pending;
  }, [allowedExpected, nowBanner?.item]);

  useEffect(() => {
    if (bannerIdx >= pendingBannerItems.length) {
      setBannerIdx(0);
    }
  }, [bannerIdx, pendingBannerItems.length]);

  useEffect(() => {
    if (
      pendingBannerItems.length <= 1 ||
      bannerPaused ||
      nowBanner?.mode === 'unavailable'
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % pendingBannerItems.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [bannerPaused, nowBanner?.mode, pendingBannerItems.length]);

  const hideCutoffNotice =
    hideCutoffCached || settingsValues[HOME_HIDE_CUTOFF_SETTING_KEY] === true;

  async function dismissCutoffNotice() {
    setHideCutoffCached(true);
    try {
      window.localStorage.setItem(HOME_HIDE_CUTOFF_CACHE_KEY, '1');
    } catch {
      // Ignore storage failures.
    }
    await saveUserSetting(HOME_HIDE_CUTOFF_SETTING_KEY, true);
  }

  const allQuickShortcuts = useMemo(
    () => parseAndSanitizeQuickShortcuts(settingsValues[HOME_QUICK_SHORTCUTS_SETTING_KEY]),
    [settingsValues]
  );

  const visibleQuickShortcuts = useMemo(
    () =>
      allQuickShortcuts.filter((sc) => {
        if (!isModuleAllowed(sc.moduleKey)) return false;
        if (sc.actionId === 'inara_open' && !authUser?.inHousehold) return false;
        return true;
      }),
    [allQuickShortcuts, authUser?.inHousehold, isModuleAllowed]
  );

  function scrollRail(direction: 'left' | 'right') {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: direction === 'left' ? -220 : 220, behavior: 'smooth' });
  }

  async function runExpectedItemAction(item: ExpectedDayItem) {
    if (busyId) return;
    setBusyId(item.id);
    try {
      if (item.actionKind === 'creatina') {
        const res = await fetch('/api/academia/creatine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ businessDate }),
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
              label: 'Creatina registrada',
              moduleId: 'academia',
              queued: false,
            });
          }
          notifyDataChanged();
          void refreshProgress();
        }
        return;
      }
      if (item.actionKind === 'treino') {
        const res = await fetch('/api/academia/workouts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessDate,
            sessionSlot: item.sessionSlot ?? 'manha',
            splitLabel: item.splitLabel ?? 'Full Body',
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
              label: `${item.title} (${item.splitLabel ?? 'Treino'})`,
              moduleId: 'academia',
              queued: false,
            });
          }
          notifyDataChanged();
          void refreshProgress();
        }
        return;
      }
      if (item.actionKind === 'avenca_manha' || item.actionKind === 'avenca_noite') {
        const shift = item.actionKind === 'avenca_manha' ? 'manha' : 'noite';
        const res = await fetch('/api/avenca/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ businessDate, shift, mode: 'unassisted', completedStepIds: [] }),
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
              label: item.title,
              moduleId: 'avenca',
              queued: false,
            });
          }
          notifyDataChanged();
          void refreshProgress();
        }
        return;
      }
      if (item.actionKind === 'agua') {
        await handleQuickWater();
        return;
      }
      if (item.actionKind === 'leitura') {
        await handleQuickReading();
        return;
      }
      if (item.actionKind === 'inara') {
        const nextTask = progressData?.todayModulesSummary.inara?.todayTasks[0];
        if (nextTask) {
          const res = await fetch(`/api/inara/tasks/${encodeURIComponent(nextTask.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'done' }),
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
                label: nextTask.title,
                moduleId: 'inara',
                queued: false,
              });
            }
            notifyDataChanged();
            void refreshProgress();
          }
        }
      }
    } catch {
      await sendCheckin({
        moduleId: item.moduleKey,
        label: item.title,
        points: item.points,
        logicalDate: businessDate,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickWater() {
    try {
      const res = await fetch('/api/companero/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logType: 'water', waterMl: 250, businessDate }),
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
      }
    } catch {
      await sendCheckin({
        moduleId: 'companero',
        label: '+250 ml água',
        points: 1,
        logicalDate: businessDate,
      });
    }
  }

  async function handleRunQuickShortcut(sc: HomeQuickShortcut) {
    if (busyId) return;
    if (sc.kind === 'module_action') {
      if (sc.actionId === 'creatine') {
        if (progressData?.todayModulesSummary.academia.creatineDone) return;
        await runExpectedItemAction({
          id: 'rail_creatina',
          moduleKey: 'academia',
          actionKind: 'creatina',
          title: sc.title,
          subtitle: 'Diária',
          time: '08:00',
          obligation: 'mandatory',
          points: 1,
          done: false,
          href: '/academia',
        });
        return;
      }
      if (sc.actionId === 'water_250') {
        setBusyId(sc.id);
        try {
          await handleQuickWater();
        } finally {
          setBusyId(null);
        }
        return;
      }
      if (sc.actionId === 'reading_15') {
        if (progressData?.todayModulesSummary.leitura.activeBookId) {
          setBusyId(sc.id);
          try {
            await handleQuickReading();
          } finally {
            setBusyId(null);
          }
        } else {
          window.location.assign('/leitura');
        }
        return;
      }
      if (sc.actionId === 'avenca_quick') {
        setQuickModuleSheet(HUB_MODULE_MAP.avenca);
        return;
      }
      return;
    }

    setBusyId(sc.id);
    try {
      await sendCheckin({
        moduleId: toEventModuleId(sc.moduleKey),
        actionType: `custom_shortcut:${sc.id}`,
        label: sc.title,
        points: sc.points ?? 1,
        logicalDate: businessDate,
        payload: {
          shortcutId: sc.id,
          customShortcut: true,
          subtitle: sc.subtitle ?? null,
        },
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickReading() {
    const activeBookId = progressData?.todayModulesSummary.leitura.activeBookId;
    if (!activeBookId) return;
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
    }
  }

  async function handleRedeemReward() {
    if (redeeming) return;
    setRedeeming(true);
    try {
      const res = await fetch('/api/rules/redeem-reward', { method: 'POST' });
      if (res.ok) {
        notifyDataChanged();
        void refreshProgress();
      }
    } finally {
      setRedeeming(false);
    }
  }

  const pointsToday = dayEval?.pointsEarned ?? streak.todayPoints;
  const floorPts = dayEval?.floorPoints ?? streak.dailyFloor;
  const idealPts = dayEval?.idealPoints ?? streak.dailyFullGoal;
  const barMax = Math.max(idealPts, pointsToday, 1);
  const fillPct = Math.min(100, (pointsToday / barMax) * 100);
  const floorPct = Math.min(100, (floorPts / barMax) * 100);
  const idealPct = Math.min(100, (idealPts / barMax) * 100);

  const agendaToday = progressData?.agendaPreview?.today ?? [];
  const agendaTomorrow = progressData?.agendaPreview?.tomorrow ?? [];

  function renderExpectedRow(item: ExpectedDayItem) {
    const modEntry = HUB_MODULE_MAP[item.moduleKey];
    const hasQuickMenu = Boolean(modEntry?.quickActions && modEntry.quickActions.length > 0);
    const canQuickComplete =
      !item.done &&
      item.actionKind !== 'proteina' &&
      (item.actionKind !== 'leitura' ||
        Boolean(progressData?.todayModulesSummary.leitura.activeBookId)) &&
      (item.actionKind !== 'inara' ||
        Boolean(progressData?.todayModulesSummary.inara?.todayTasks.length));

    return (
      <div key={item.id} className={`${styles.row} ${item.done ? styles.rowDone : ''}`}>
        {hasQuickMenu ? (
          <button
            type="button"
            className={styles.rowLink}
            style={{ textAlign: 'left' }}
            onClick={() => setQuickModuleSheet(modEntry)}
          >
            <span className={styles.iconBox}>
              <ModuleIcon id={item.moduleKey} />
            </span>
            <span className={styles.rowCopy}>
              <span className={styles.rowTitle}>
                {item.title}
                <span className={styles.timeTag}>{item.time}</span>
              </span>
              <span className={styles.rowMeta}>{item.subtitle} · Atalhos</span>
            </span>
          </button>
        ) : (
          <Link href={item.href} className={styles.rowLink}>
            <span className={styles.iconBox}>
              <ModuleIcon id={item.moduleKey} />
            </span>
            <span className={styles.rowCopy}>
              <span className={styles.rowTitle}>
                {item.title}
                <span className={styles.timeTag}>{item.time}</span>
              </span>
              <span className={styles.rowMeta}>{item.subtitle}</span>
            </span>
          </Link>
        )}

        {item.done ? (
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.actionBtnDone}`}
            disabled
          >
            <Check size={14} strokeWidth={2.25} aria-hidden="true" />
            <span>Feito</span>
          </button>
        ) : canQuickComplete ? (
          <button
            type="button"
            className={styles.actionBtn}
            disabled={busyId === item.id}
            onClick={() => void runExpectedItemAction(item)}
          >
            {busyId === item.id ? '...' : `+${item.points} pt`}
          </button>
        ) : (
          <Link href={item.href} className={styles.actionBtn}>
            Abrir
          </Link>
        )}
      </div>
    );
  }

  if (!progressData) {
    return (
      <HubLoadingScreen
        variant="fullscreen"
        onRetry={() => void refreshProgress()}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={greetingTitle}
        subtitle={dateSubtitle}
        right={
          isModuleAllowed('calendario') ? (
            <Link
              href="/calendario"
              className={styles.calendarShortcut}
              aria-label="Abrir Calendário Geral"
              title="Calendário Geral"
            >
              <CalendarDays size={18} strokeWidth={1.75} aria-hidden="true" />
              <span className={styles.calendarShortcutLabel}>Calendário</span>
            </Link>
          ) : null
        }
      />

      {/* Compact sticky strip triggered by IntersectionObserver */}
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
              {pointsToday}/{idealPts} pts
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
          value={pointsToday}
          max={idealPts}
          markerValue={floorPts}
          thin
          label="Ofensiva compacta"
        />
      </div>

      <div className={styles.page}>
        {/* Rotating Pending Activities Banner */}
        {(() => {
          const isUnavailable = nowBanner?.mode === 'unavailable';
          const activePending = !isUnavailable ? pendingBannerItems[bannerIdx] ?? null : null;
          const isAllDone = !isUnavailable && pendingBannerItems.length === 0;
          const activeModAccent = activePending
            ? HUB_MODULE_MAP[activePending.moduleKey]?.accentToken
            : undefined;
          const canCompleteBannerItem =
            activePending &&
            activePending.actionKind !== 'proteina' &&
            (activePending.actionKind !== 'leitura' ||
              Boolean(progressData?.todayModulesSummary.leitura.activeBookId)) &&
            (activePending.actionKind !== 'inara' ||
              Boolean(progressData?.todayModulesSummary.inara?.todayTasks.length));

          return (
            <section
              className={`${styles.nowBanner} ${
                isAllDone
                  ? styles.nowBannerDone
                  : activePending?.obligation === 'mandatory'
                  ? styles.nowBannerMandatory
                  : ''
              }`}
              data-module-accent={activeModAccent}
              aria-label="Atividades pendentes de agora"
              onMouseEnter={() => setBannerPaused(true)}
              onMouseLeave={() => setBannerPaused(false)}
              onTouchStart={() => setBannerPaused(true)}
              onFocus={() => setBannerPaused(true)}
              onBlur={() => setBannerPaused(false)}
            >
              {activePending ? (
                <div key={activePending.id} className={styles.nowBannerSlide}>
                  <div className={styles.nowBannerCopy}>
                    <span className={styles.nowEyebrow}>
                      {activePending.obligation === 'mandatory' ? 'Pendente · ' : 'Opcional · '}
                      {activePending.time} · {HUB_MODULE_MAP[activePending.moduleKey]?.shortLabel ?? HUB_MODULE_MAP[activePending.moduleKey]?.label ?? activePending.moduleKey}
                    </span>
                    <h2 className={styles.nowTitle}>{activePending.title}</h2>
                    <p className={styles.nowSubtitle}>{activePending.subtitle}</p>
                    {pendingBannerItems.length > 1 ? (
                      <span className={styles.nowNext}>
                        {bannerIdx + 1} de {pendingBannerItems.length} pendentes hoje
                      </span>
                    ) : null}
                  </div>

                  <div className={styles.nowActions}>
                    {canCompleteBannerItem ? (
                      <button
                        type="button"
                        className={styles.nowPrimaryBtn}
                        disabled={busyId === activePending.id}
                        onClick={() => void runExpectedItemAction(activePending)}
                      >
                        <Sparkles size={15} strokeWidth={2} aria-hidden="true" />
                        <span>
                          {busyId === activePending.id
                            ? 'Salvando...'
                            : `Concluir (+${activePending.points} pt)`}
                        </span>
                      </button>
                    ) : null}
                    <Link href={activePending.href} className={styles.nowSecondaryBtn}>
                      Abrir módulo
                    </Link>
                  </div>
                </div>
              ) : (
                <div className={styles.nowBannerSlide}>
                  <div className={styles.nowBannerCopy}>
                    <span className={styles.nowEyebrow}>
                      {isUnavailable
                        ? nowBanner?.eyebrow ?? `Agora · ${currentHhmm}`
                        : `Em dia · ${currentHhmm}`}
                    </span>
                    <h2 className={styles.nowTitle}>
                      {isUnavailable ? nowBanner?.title ?? 'Momento de descanso' : 'Tudo em dia por agora'}
                    </h2>
                    <p className={styles.nowSubtitle}>
                      {isUnavailable
                        ? nowBanner?.subtitle ?? 'Sem cobranças neste horário.'
                        : 'Você concluiu as atividades programadas de hoje. Aproveite seu dia.'}
                    </p>
                  </div>
                  <div className={styles.nowActions}>
                    <Link href="/progresso" className={styles.nowSecondaryBtn}>
                      Ver progresso
                    </Link>
                  </div>
                </div>
              )}

              {!isUnavailable && pendingBannerItems.length > 1 ? (
                <div className={styles.nowBannerFooter}>
                  <div className={styles.nowCarouselControls}>
                    <button
                      type="button"
                      className={styles.nowArrowBtn}
                      onClick={() =>
                        setBannerIdx(
                          (prev) =>
                            (prev - 1 + pendingBannerItems.length) % pendingBannerItems.length
                        )
                      }
                      aria-label="Atividade pendente anterior"
                    >
                      <ChevronLeft size={14} strokeWidth={2} />
                    </button>
                    <div className={styles.nowDots} role="tablist" aria-label="Pendentes do dia">
                      {pendingBannerItems.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === bannerIdx}
                          aria-label={`Ir para ${item.title}`}
                          className={`${styles.nowDot} ${
                            idx === bannerIdx ? styles.nowDotActive : ''
                          }`}
                          onClick={() => setBannerIdx(idx)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className={styles.nowArrowBtn}
                      onClick={() =>
                        setBannerIdx((prev) => (prev + 1) % pendingBannerItems.length)
                      }
                      aria-label="Próxima atividade pendente"
                    >
                      <ChevronRight size={14} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          );
        })()}

        <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />

        {hydrated &&
        realClock.isLateNightWindow &&
        state.settings.simulatedDayOffset === 0 &&
        !hideCutoffNotice ? (
          <div className={styles.notice} role="note">
            <span className={styles.noticeText}>
              {realClock.timeLabel} — antes das 04:00, registros contam para{' '}
              {formatShortDate(businessDate)}.
            </span>
            <button
              type="button"
              className={styles.noticeDismiss}
              onClick={() => void dismissCutoffNotice()}
            >
              Não avisar novamente
            </button>
          </div>
        ) : null}

        {/* 100% Customizable Quick Action Rail */}
        <section className={styles.railSection} aria-label="Acesso rápido do dia">
          <div className={styles.railHeader}>
            <span className={styles.railTitle}>Acesso rápido do dia</span>
            <div className={styles.railControls}>
              <button
                type="button"
                className={styles.railCustomizeBtn}
                onClick={() => setShortcutsSheetOpen(true)}
              >
                <SlidersHorizontal size={13} strokeWidth={2} aria-hidden="true" />
                <span>Personalizar atalhos</span>
              </button>
              {!railExpanded && visibleQuickShortcuts.length > 0 ? (
                <>
                  <button
                    type="button"
                    className={styles.railNavBtn}
                    onClick={() => scrollRail('left')}
                    aria-label="Rolar trilho para a esquerda"
                  >
                    <ChevronLeft size={16} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    className={styles.railNavBtn}
                    onClick={() => scrollRail('right')}
                    aria-label="Rolar trilho para a direita"
                  >
                    <ChevronRight size={16} strokeWidth={2} />
                  </button>
                </>
              ) : null}
              {visibleQuickShortcuts.length > 0 ? (
                <button
                  type="button"
                  className={styles.railExpandBtn}
                  onClick={() => setRailExpanded((v) => !v)}
                >
                  {railExpanded ? 'Recolher' : 'Expandir'}
                </button>
              ) : null}
            </div>
          </div>

          {visibleQuickShortcuts.length === 0 ? (
            <div className={styles.railEmptyCard}>
              <span>Nenhum atalho configurado na sua Home.</span>
              <button
                type="button"
                className={styles.inlineLink}
                onClick={() => setShortcutsSheetOpen(true)}
              >
                Adicionar atalho
              </button>
            </div>
          ) : (
            <div
              ref={railRef}
              className={`${styles.railTrack} ${railExpanded ? styles.railExpanded : ''}`}
            >
              {visibleQuickShortcuts.map((sc) => {
                const modMeta = HUB_MODULE_MAP[sc.moduleKey];
                const isCreatineDone =
                  sc.kind === 'module_action' &&
                  sc.actionId === 'creatine' &&
                  Boolean(progressData?.todayModulesSummary.academia.creatineDone);

                const navHref =
                  sc.kind === 'module_action'
                    ? sc.actionId === 'inara_open'
                      ? '/inara'
                      : sc.actionId === 'financas_open'
                      ? '/financas'
                      : sc.actionId === 'calendar_open'
                      ? '/calendario'
                      : sc.actionId === 'reading_15' &&
                        !progressData?.todayModulesSummary.leitura.activeBookId
                      ? '/leitura'
                      : null
                    : null;

                let metaText = sc.subtitle || '';
                if (sc.kind === 'module_action') {
                  if (sc.actionId === 'creatine') {
                    metaText = isCreatineDone ? 'Concluída hoje' : sc.subtitle || '1 toque · +1 pt';
                  } else if (sc.actionId === 'water_250') {
                    metaText = `${progressData?.todayModulesSummary.companero.totalWaterMl ?? 0} ml hoje`;
                  } else if (sc.actionId === 'reading_15') {
                    metaText =
                      progressData?.todayModulesSummary.leitura.activeBookTitle ||
                      'Escolher livro ativo';
                  } else if (!metaText) {
                    metaText = modMeta?.shortLabel ?? modMeta?.label ?? 'Abrir módulo';
                  }
                } else if (!metaText) {
                  metaText = `+${sc.points ?? 1} pt · ${modMeta?.shortLabel ?? modMeta?.label ?? sc.moduleKey}`;
                }

                const cardInner = (
                  <>
                    <span className={`${styles.railCardTop} ${styles.railCardAccentTop}`}>
                      <ShortcutIcon iconKey={sc.iconKey} size={16} />
                      {isCreatineDone ? (
                        <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                      ) : null}
                    </span>
                    <span className={styles.railCardTitle}>{sc.title}</span>
                    <span className={styles.railCardMeta}>{metaText}</span>
                  </>
                );

                if (navHref) {
                  return (
                    <Link
                      key={sc.id}
                      href={navHref}
                      className={styles.railCard}
                      data-module-accent={modMeta?.accentToken ?? 'calendario'}
                    >
                      {cardInner}
                    </Link>
                  );
                }

                return (
                  <button
                    key={sc.id}
                    type="button"
                    className={`${styles.railCard} ${isCreatineDone ? styles.railCardDone : ''}`}
                    data-module-accent={modMeta?.accentToken ?? 'calendario'}
                    disabled={isCreatineDone || busyId === sc.id}
                    onClick={() => void handleRunQuickShortcut(sc)}
                  >
                    {cardInner}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Balanced 2-column desktop layout (~62% / ~38%) */}
        <div className={styles.layoutGrid}>
          <div className={styles.mainCol}>
            <div>
              <SectionHeader
                title={
                  dayEval
                    ? `Obrigatórios de hoje (${dayEval.mandatoryDone}/${dayEval.mandatoryTotal})`
                    : 'Obrigatórios de hoje'
                }
                action={
                  <Link href="/ajustes/regras" className={styles.inlineLink}>
                    Editar regras
                  </Link>
                }
              />
              {!dayEval || dayEval.mandatoryItems.filter((i) => isModuleAllowed(i.moduleKey)).length === 0 ? (
                <EmptyState
                  title="Dia leve sem obrigatórios"
                  description="Aproveite para descansar ou escolha um hábito opcional abaixo."
                />
              ) : (
                <div className={styles.rowsCard}>
                  {dayEval.mandatoryItems
                    .filter((i) => isModuleAllowed(i.moduleKey))
                    .map(renderExpectedRow)}
                </div>
              )}
            </div>

            <div>
              <SectionHeader
                title="Opcionais & Bônus"
                action={
                  <Link href="/apps" className={styles.inlineLink}>
                    Todos os módulos
                  </Link>
                }
              />
              {!dayEval || dayEval.optionalItems.filter((i) => isModuleAllowed(i.moduleKey)).length === 0 ? (
                <EmptyState
                  title="Sem itens opcionais configurados"
                  description="Ajuste Leitura, Inara ou extras em Ajustes > Regras dos Módulos."
                />
              ) : (
                <div className={styles.rowsCard}>
                  {dayEval.optionalItems
                    .filter((i) => isModuleAllowed(i.moduleKey))
                    .map(renderExpectedRow)}
                </div>
              )}
            </div>

            <div className={styles.footerLinks}>
              {isModuleAllowed('calendario') ? (
                <Link href="/calendario" className={styles.inlineLink}>
                  Calendário Geral
                </Link>
              ) : null}
              <Link href="/apps" className={styles.inlineLink}>
                Módulos
              </Link>
              <Link href="/metas" className={styles.inlineLink}>
                Metas
              </Link>
              <Link href="/ajustes/regras" className={styles.inlineLink}>
                Regras
              </Link>
            </div>
          </div>

          <aside className={styles.sideCol} aria-label="Painel vivo">
            {/* 3-Layer Streak Card */}
            <section className={styles.streakCard} aria-label="Ofensiva em 3 camadas">
              <div className={styles.heroTop}>
                <div className={styles.heroCountWrap}>
                  <span className={styles.heroStar} aria-hidden="true">
                    <BrandMark
                      icon={effectiveAppearance.brandIcon}
                      monogramChar={monogramChar}
                      size={26}
                    />
                  </span>
                  <span className={styles.heroNumber}>{streak.currentStreak}</span>
                  <div className={styles.heroLabelBlock}>
                    <span className={styles.heroUnit}>
                      {streak.currentStreak === 1 ? 'dia de ofensiva' : 'dias de ofensiva'}
                    </span>
                    <span className={styles.heroSub}>
                      {pointsToday} pts hoje · recorde {streak.longestStreak}d
                    </span>
                  </div>
                </div>
                <span className={styles.shieldInline}>
                  <Shield size={13} strokeWidth={1.75} aria-hidden="true" />
                  {streak.shields}/{streak.maxShields}
                </span>
              </div>

              <span
                className={`${styles.statusPill} ${
                  dayEval?.status === 'ideal_met'
                    ? styles.statusPillStar
                    : dayEval?.status === 'floor_met'
                    ? styles.statusPillGreen
                    : ''
                }`}
              >
                {dayEval?.status === 'ideal_met' ? (
                  <Star size={12} strokeWidth={2.2} aria-hidden="true" />
                ) : null}
                {dayEval?.statusLabel ?? 'Acompanhe seu dia'}
              </span>

              <div>
                <div
                  className={styles.dualTrack}
                  role="progressbar"
                  aria-valuenow={pointsToday}
                  aria-valuemin={0}
                  aria-valuemax={barMax}
                  aria-label="Progresso em relação ao piso e à média ideal"
                >
                  <div
                    className={`${styles.dualFill} ${
                      dayEval?.status === 'ideal_met' ? styles.dualFillStar : ''
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                  {floorPct > 0 && floorPct < 100 ? (
                    <span
                      className={styles.dualMarker}
                      style={{ left: `${floorPct}%` }}
                      title={`Piso: ${floorPts} pts`}
                    />
                  ) : null}
                  {idealPct > 0 && idealPct < 100 ? (
                    <span
                      className={styles.dualMarker}
                      style={{ left: `${idealPct}%` }}
                      title={`Média Ideal: ${idealPts} pts`}
                    />
                  ) : null}
                </div>
                <div className={styles.dualLegend} style={{ marginTop: 6 }}>
                  <span>Piso: {floorPts} pts</span>
                  <span>Ideal ★: {idealPts} pts</span>
                </div>
              </div>

              {bonus && bonus.bonusShieldEnabled ? (
                <p className={styles.heroSub}>
                  Próximo escudo bônus: {bonus.idealDaysTowardNextShield}/{bonus.nextShieldTarget}{' '}
                  Dias Estrela
                </p>
              ) : null}

              {bonus && bonus.customRewardEnabled ? (
                <div className={styles.rewardBox}>
                  <div className={styles.rewardHeader}>
                    <span>{bonus.customRewardTitle || 'Recompensa pessoal'}</span>
                    <span>
                      {Math.min(bonus.customRewardAvailableDays, bonus.customRewardTargetDays)}/
                      {bonus.customRewardTargetDays} ★
                    </span>
                  </div>
                  <ProgressBar
                    value={bonus.customRewardAvailableDays}
                    max={bonus.customRewardTargetDays}
                    thin
                    label="Progresso da recompensa pessoal"
                  />
                  {bonus.customRewardCanRedeem ? (
                    <Button
                      size="sm"
                      variant="primary"
                      fullWidth
                      disabled={redeeming}
                      onClick={() => void handleRedeemReward()}
                    >
                      {redeeming ? 'Resgatando...' : 'Resgatar recompensa'}
                    </Button>
                  ) : null}
                </div>
              ) : null}

              <hr className={styles.summaryDivider} />
              <div className={styles.footerLinks}>
                <Link href="/progresso" className={styles.inlineLink}>
                  Histórico completo
                </Link>
                <Link href="/ajustes/ofensiva" className={styles.inlineLink}>
                  Ajustar piso &amp; bônus
                </Link>
              </div>
            </section>

            {/* Agenda Preview (Today & Tomorrow) */}
            <section className={styles.streakCard} aria-label="Prévia da agenda">
              <div className={styles.heroTop}>
                <span className={styles.heroUnit}>Agenda · Hoje &amp; Amanhã</span>
                <Link href="/calendario" className={styles.inlineLink}>
                  Abrir
                </Link>
              </div>

              {progressData?.upcomingFinanceBills &&
              progressData.upcomingFinanceBills.length > 0 ? (
                <Link href="/financas" className={styles.agendaItem}>
                  <span className={styles.agendaCopy}>
                    <span className={`${styles.agendaDot} ${styles.dotOchre}`} />
                    <span className={styles.agendaTitle}>
                      {progressData.upcomingFinanceBills.length === 1
                        ? `Conta vencendo: ${progressData.upcomingFinanceBills[0].title}`
                        : `${progressData.upcomingFinanceBills.length} contas fixas vencendo em até 3 dias`}
                    </span>
                  </span>
                  <span className={styles.agendaMeta}>Ver Finanças</span>
                </Link>
              ) : null}

              <div className={styles.agendaGroup}>
                <span className={styles.agendaGroupTitle}>Hoje</span>
                {agendaToday.length === 0 ? (
                  <p className={styles.heroSub}>Sem compromissos extras hoje.</p>
                ) : (
                  agendaToday.map((ag) => (
                    <Link key={ag.id} href={ag.href} className={styles.agendaItem}>
                      <span className={styles.agendaCopy}>
                        <span
                          className={`${styles.agendaDot} ${
                            ag.tone === 'green'
                              ? styles.dotGreen
                              : ag.tone === 'red'
                              ? styles.dotRed
                              : ag.tone === 'ochre'
                              ? styles.dotOchre
                              : ''
                          }`}
                        />
                        <span className={styles.agendaTitle}>{ag.title}</span>
                      </span>
                      <span className={styles.agendaMeta}>{ag.meta}</span>
                    </Link>
                  ))
                )}
              </div>

              <div className={styles.agendaGroup}>
                <span className={styles.agendaGroupTitle}>Amanhã</span>
                {agendaTomorrow.length === 0 ? (
                  <p className={styles.heroSub}>Nada agendado para amanhã.</p>
                ) : (
                  agendaTomorrow.map((ag) => (
                    <Link key={ag.id} href={ag.href} className={styles.agendaItem}>
                      <span className={styles.agendaCopy}>
                        <span
                          className={`${styles.agendaDot} ${
                            ag.tone === 'green'
                              ? styles.dotGreen
                              : ag.tone === 'red'
                              ? styles.dotRed
                              : ag.tone === 'ochre'
                              ? styles.dotOchre
                              : ''
                          }`}
                        />
                        <span className={styles.agendaTitle}>{ag.title}</span>
                      </span>
                      <span className={styles.agendaMeta}>{ag.meta}</span>
                    </Link>
                  ))
                )}
              </div>
            </section>
          </aside>
        </div>

        <RecentUndoSection title="Ações de hoje" />
      </div>

      <ModuleQuickMenuSheet
        module={quickModuleSheet}
        onClose={() => setQuickModuleSheet(null)}
      />

      <QuickShortcutsSheet
        open={shortcutsSheetOpen}
        onClose={() => setShortcutsSheetOpen(false)}
        shortcuts={allQuickShortcuts}
        onSave={async (next) => saveUserSetting(HOME_QUICK_SHORTCUTS_SETTING_KEY, next)}
      />
    </>
  );
}
