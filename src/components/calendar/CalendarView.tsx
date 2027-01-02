'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Layers,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  getDefaultUnavailableForInara,
  isTimeInScheduleForDate,
  TIME_OFF_KIND_LABELS,
  type AvailabilityScheduleInput,
  type TimeOffInput,
  type TimeOffKind,
} from '@/core/calendar/availabilityEngine';
import { buildGoogleCalendarTemplateUrl } from '@/core/calendar/ics';
import {
  addIsoDays,
  enumerateDateRange,
  getWeekdayOfIsoDate,
  RECURRENCE_TYPE_LABELS,
  type CalendarCategoryColorToken,
  type ExpandedRecurringOccurrence,
  type RecurrenceType,
} from '@/core/calendar/recurrence';
import {
  buildCalendarMonthCells,
  formatMonthLabelPt,
  shiftMonthYm,
  type UnifiedCalendarItemInput,
} from '@/core/sprint3/calendar';
import type {
  CalendarCategoryDto,
  CalendarExternalEventDto,
  CalendarMonthResponse,
} from '@/core/sprint3/types';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import styles from './CalendarView.module.scss';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';

type CalendarViewMode = 'month' | 'week' | 'agenda';
type LayerKey =
  | 'work'
  | 'time_off'
  | 'routines'
  | 'google'
  | 'casa'
  | 'financas'
  | 'academia'
  | 'avenca'
  | 'leitura'
  | 'metas';

const DOW_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DOW_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const LAYER_META: { key: LayerKey; label: string }[] = [
  { key: 'work', label: 'Expediente' },
  { key: 'time_off', label: 'Férias/Folgas' },
  { key: 'routines', label: 'Rotinas & Compromissos' },
  { key: 'google', label: 'Google Agenda' },
  { key: 'casa', label: 'Casa (Inara)' },
  { key: 'financas', label: 'Finanças' },
  { key: 'academia', label: 'Academia' },
  { key: 'avenca', label: 'Avenca' },
  { key: 'leitura', label: 'Leitura' },
  { key: 'metas', label: 'Metas' },
];

function getDotColorClass(token: CalendarCategoryColorToken): string {
  switch (token) {
    case 'green':
      return styles.dotGreen;
    case 'red':
      return styles.dotRed;
    case 'amber':
      return styles.dotAmber;
    case 'plum':
      return styles.dotPlum;
    case 'ink':
      return styles.dotInk;
    default:
      return styles.dotCobalt;
  }
}

function getToneBorderClass(token: string): string {
  switch (token) {
    case 'green':
      return styles.toneGreen;
    case 'red':
      return styles.toneRed;
    case 'amber':
      return styles.toneAmber;
    case 'ochre':
      return styles.toneOchre;
    case 'plum':
      return styles.tonePlum;
    case 'ink':
      return styles.toneInk;
    default:
      return styles.toneCobalt;
  }
}

function formatBrDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatShortBrDay(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function getSundayOfWeek(isoDate: string): string {
  const dow = getWeekdayOfIsoDate(isoDate);
  return addIsoDays(isoDate, -dow);
}

export function CalendarView() {
  const { authUser, dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();

  const initialToday = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [monthYm, setMonthYm] = useState<string>(() => initialToday.slice(0, 7));
  const [anchorDate, setAnchorDate] = useState<string>(initialToday);
  const [selectedDate, setSelectedDate] = useState<string>(initialToday);
  const [logicalToday, setLogicalToday] = useState<string>(initialToday);

  const [items, setItems] = useState<UnifiedCalendarItemInput[]>([]);
  const [recurringOccurrences, setRecurringOccurrences] = useState<ExpandedRecurringOccurrence[]>([]);
  const [schedules, setSchedules] = useState<AvailabilityScheduleInput[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOffInput[]>([]);
  const [categories, setCategories] = useState<CalendarCategoryDto[]>([]);
  const [externalEvents, setExternalEvents] = useState<CalendarExternalEventDto[]>([]);
  const [dayStatusMap, setDayStatusMap] = useState<
    Record<string, 'ideal' | 'floor' | 'protected_time_off'>
  >({});
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Layer & category filters (collapsed inside popover)
  const [layersOpen, setLayersOpen] = useState(false);
  const layersWrapRef = useRef<HTMLDivElement | null>(null);
  const [activeLayers, setActiveLayers] = useState<Record<LayerKey, boolean>>({
    work: true,
    time_off: true,
    routines: true,
    google: true,
    casa: true,
    financas: true,
    academia: true,
    avenca: true,
    leitura: true,
    metas: true,
  });
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);

  // New item modal (single or recurring routine)
  const [newItemOpen, setNewItemOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newStartDate, setNewStartDate] = useState(initialToday);
  const [newEndDate, setNewEndDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newRecurrenceType, setNewRecurrenceType] = useState<RecurrenceType>('none');
  const [newRecurrenceDays, setNewRecurrenceDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [newDayOfMonth, setNewDayOfMonth] = useState('1');
  const [newActionable, setNewActionable] = useState(true);
  const [newBlocksInara, setNewBlocksInara] = useState(false);
  const [newIsHousehold, setNewIsHousehold] = useState(false);
  const [newNotes, setNewNotes] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Quick time-off modal
  const [timeOffOpen, setTimeOffOpen] = useState(false);
  const [toKind, setToKind] = useState<TimeOffKind>('day_off_home');
  const [toTitle, setToTitle] = useState('');
  const [toStart, setToStart] = useState(initialToday);
  const [toEnd, setToEnd] = useState(initialToday);
  const [toHideWork, setToHideWork] = useState(true);
  const [toPauseStreak, setToPauseStreak] = useState(false);
  const [savingTo, setSavingTo] = useState(false);

  const monthCells = useMemo(() => buildCalendarMonthCells(monthYm), [monthYm]);
  const weekStart = useMemo(() => getSundayOfWeek(anchorDate), [anchorDate]);
  const weekDates = useMemo(() => enumerateDateRange(weekStart, addIsoDays(weekStart, 6)), [weekStart]);
  const agendaDates = useMemo(
    () => enumerateDateRange(anchorDate, addIsoDays(anchorDate, 13)),
    [anchorDate]
  );

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const monthFrom = monthCells[0]?.date;
      const monthTo = monthCells[monthCells.length - 1]?.date;
      let query =
        monthFrom && monthTo
          ? `?month=${encodeURIComponent(monthYm)}&from=${encodeURIComponent(monthFrom)}&to=${encodeURIComponent(monthTo)}`
          : `?month=${encodeURIComponent(monthYm)}`;
      if (viewMode === 'week') {
        query = `?from=${encodeURIComponent(weekDates[0])}&to=${encodeURIComponent(weekDates[6])}`;
      } else if (viewMode === 'agenda') {
        query = `?from=${encodeURIComponent(agendaDates[0])}&to=${encodeURIComponent(agendaDates[agendaDates.length - 1])}`;
      }
      const res = await fetch(`/api/calendar${query}`, { cache: 'no-store' });
      const data = (await res.json()) as CalendarMonthResponse & { error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Não foi possível carregar o calendário.');
        return;
      }
      setItems(data.items ?? []);
      setRecurringOccurrences(data.recurringOccurrences ?? []);
      setSchedules(data.schedules ?? []);
      setTimeOff(data.timeOff ?? []);
      setCategories(data.categories ?? []);
      setExternalEvents(data.externalEvents ?? []);
      setDayStatusMap(data.dayStatusMap ?? {});
      if (data.logicalToday) {
        setLogicalToday(data.logicalToday);
      }
    } catch {
      setError('Sem conexão ao carregar o calendário.');
    } finally {
      setLoading(false);
      setHasLoadedOnce(true);
    }
  }, [monthYm, monthCells, viewMode, weekDates, agendaDates]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar, dataVersion]);

  useEffect(() => {
    const onFocus = () => void loadCalendar();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadCalendar();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadCalendar]);

  useEffect(() => {
    if (!layersOpen) return;
    const onDocClick = (event: MouseEvent) => {
      if (layersWrapRef.current && !layersWrapRef.current.contains(event.target as Node)) {
        setLayersOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLayersOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [layersOpen]);

  const activeLayerCount = useMemo(
    () => LAYER_META.reduce((acc, l) => acc + (activeLayers[l.key] ? 1 : 0), 0),
    [activeLayers]
  );

  function applyLayerPreset(preset: 'all' | 'essentials' | 'none') {
    if (preset === 'all') {
      setActiveLayers({
        work: true,
        time_off: true,
        routines: true,
        google: true,
        casa: true,
        financas: true,
        academia: true,
        avenca: true,
        leitura: true,
        metas: true,
      });
      return;
    }
    if (preset === 'essentials') {
      setActiveLayers({
        work: true,
        time_off: true,
        routines: true,
        google: true,
        casa: true,
        financas: true,
        academia: false,
        avenca: false,
        leitura: false,
        metas: false,
      });
      return;
    }
    setActiveLayers({
      work: false,
      time_off: false,
      routines: false,
      google: false,
      casa: false,
      financas: false,
      academia: false,
      avenca: false,
      leitura: false,
      metas: false,
    });
  }

  function toggleLayer(key: LayerKey) {
    setActiveLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function showToast(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 2800);
  }

  function getSchedulesForDate(dateStr: string) {
    const activeTimeOffs = timeOff.filter((t) => t.startDate <= dateStr && dateStr <= t.endDate);
    const hideWork = activeTimeOffs.some((t) => t.hideWorkBlocks);
    const dow = getWeekdayOfIsoDate(dateStr);
    const prevDow = getWeekdayOfIsoDate(addIsoDays(dateStr, -1));

    const matching: { type: 'work' | 'sleep'; label: string; range: string }[] = [];
    for (const s of schedules) {
      if (!s.isActive) continue;
      if (s.blockType === 'work' && hideWork && activeLayers.time_off) continue;
      if (s.blockType === 'work' && !activeLayers.work) continue;
      const isMatch = s.daysOfWeek.includes(dow);
      const isOvernightPrev =
        s.blockType === 'sleep' && s.startTime > s.endTime && s.daysOfWeek.includes(prevDow);
      if (isMatch || isOvernightPrev) {
        // sanity check helper call
        void isTimeInScheduleForDate;
        matching.push({
          type: s.blockType,
          label: s.label,
          range: `${s.startTime}–${s.endTime}`,
        });
      }
    }
    return { activeTimeOffs, blocks: matching };
  }

  const filteredItemsByDate = useMemo(() => {
    const map = new Map<
      string,
      {
        unified: UnifiedCalendarItemInput[];
        recurring: ExpandedRecurringOccurrence[];
        external: CalendarExternalEventDto[];
      }
    >();

    const ensure = (d: string) => {
      let bucket = map.get(d);
      if (!bucket) {
        bucket = { unified: [], recurring: [], external: [] };
        map.set(d, bucket);
      }
      return bucket;
    };

    const selectedCategoryName =
      selectedCategoryId === 'all'
        ? null
        : categories.find((c) => c.id === selectedCategoryId)?.name.toLowerCase() ?? null;

    for (const item of items) {
      const layerOn =
        item.filterBucket === 'pessoal'
          ? activeLayers.routines
          : activeLayers[item.filterBucket];
      if (!layerOn) continue;
      if (selectedCategoryId !== 'all') {
        if (item.source !== 'calendar_event') continue;
        if (
          selectedCategoryName &&
          item.category?.toLowerCase() !== selectedCategoryName
        ) {
          continue;
        }
      }
      ensure(item.date).unified.push(item);
    }

    if (activeLayers.routines) {
      for (const occ of recurringOccurrences) {
        if (selectedCategoryId !== 'all' && occ.categoryId !== selectedCategoryId) continue;
        ensure(occ.occurrenceDate).recurring.push(occ);
      }
    }

    if (activeLayers.google && selectedCategoryId === 'all') {
      for (const ext of externalEvents) {
        ensure(ext.eventDate).external.push(ext);
      }
    }

    return map;
  }, [items, recurringOccurrences, externalEvents, activeLayers, selectedCategoryId, categories]);

  async function handleToggleInaraTask(item: UnifiedCalendarItemInput) {
    if (!item.taskId || togglingTaskId) return;
    setTogglingTaskId(item.taskId);
    try {
      const nextStatus = item.completed ? 'todo' : 'done';
      const res = await fetch(`/api/inara/tasks/${encodeURIComponent(item.taskId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        eventId?: string;
        clientEventId?: string;
        error?: string;
      };
      if (!res.ok || json.ok === false) {
        setError(json.error ?? 'Não foi possível atualizar a tarefa.');
        return;
      }
      if (nextStatus === 'done' && (json.clientEventId || json.eventId)) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: item.title,
          moduleId: 'inara',
          queued: false,
        });
      } else {
        showToast(nextStatus === 'done' ? 'Tarefa concluída.' : 'Tarefa reaberta.');
      }
      await loadCalendar();
      notifyDataChanged();
      void refreshProgress();
    } catch {
      setError('Sem conexão ao atualizar tarefa.');
    } finally {
      setTogglingTaskId(null);
    }
  }

  async function handleToggleOccurrence(occ: ExpandedRecurringOccurrence) {
    try {
      const res = await fetch('/api/calendar/occurrences/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: occ.itemId,
          occurrenceDate: occ.occurrenceDate,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        occurrenceStatus?: 'pending' | 'done' | 'skipped';
        completedAt?: string | null;
      };
      if (res.ok && json.ok) {
        setRecurringOccurrences((prev) =>
          prev.map((row) =>
            row.occurrenceKey === occ.occurrenceKey
              ? {
                  ...row,
                  occurrenceStatus: json.occurrenceStatus ?? 'pending',
                  completedAt: json.completedAt ?? null,
                }
              : row
          )
        );
      }
    } catch {
      setError('Não foi possível atualizar a ocorrência.');
    }
  }

  async function handleDeleteRecurring(itemId: string) {
    try {
      const res = await fetch(`/api/calendar/recurring/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Rotina removida.');
        await loadCalendar();
        notifyDataChanged();
      }
    } catch {
      setError('Erro ao remover rotina.');
    }
  }

  async function handleDeleteLegacyEvent(unifiedId: string) {
    const rawId = unifiedId.replace(/^cal_/, '');
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(rawId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        showToast('Compromisso removido.');
        await loadCalendar();
        notifyDataChanged();
      }
    } catch {
      setError('Erro ao remover compromisso.');
    }
  }

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || savingItem) return;
    setSavingItem(true);
    setError('');
    try {
      const res = await fetch('/api/calendar/recurring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          categoryId: newCategoryId || null,
          startDate: newStartDate || selectedDate,
          endDate: newEndDate || null,
          startTime: newStartTime || null,
          endTime: newEndTime || null,
          recurrenceType: newRecurrenceType,
          recurrenceDays: newRecurrenceDays,
          recurrenceDayOfMonth:
            newRecurrenceType === 'monthly_day' ? Number(newDayOfMonth) || 1 : null,
          isActionable: newActionable,
          blocksInara: newBlocksInara,
          isHousehold: newIsHousehold,
          notes: newNotes.trim(),
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao salvar item.');
        return;
      }
      setNewTitle('');
      setNewEndDate('');
      setNewStartTime('');
      setNewEndTime('');
      setNewNotes('');
      setNewBlocksInara(false);
      setNewIsHousehold(false);
      setNewItemOpen(false);
      showToast('Item salvo no Super Calendário.');
      await loadCalendar();
      notifyDataChanged();
    } catch {
      setError('Sem conexão ao salvar item.');
    } finally {
      setSavingItem(false);
    }
  }

  async function handleCreateTimeOff(e: React.FormEvent) {
    e.preventDefault();
    if (!toTitle.trim() || savingTo) return;
    setSavingTo(true);
    setError('');
    try {
      const res = await fetch('/api/calendar/time-off', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: toKind,
          title: toTitle.trim(),
          startDate: toStart,
          endDate: toEnd || toStart,
          hideWorkBlocks: toHideWork,
          pauseStreak: toPauseStreak,
          unavailableForInara: getDefaultUnavailableForInara(toKind),
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao registrar período.');
        return;
      }
      setToTitle('');
      setTimeOffOpen(false);
      showToast('Período salvo.');
      await loadCalendar();
      notifyDataChanged();
    } catch {
      setError('Sem conexão ao salvar período.');
    } finally {
      setSavingTo(false);
    }
  }

  function handlePrev() {
    if (viewMode === 'month') {
      setMonthYm((m) => shiftMonthYm(m, -1));
    } else if (viewMode === 'week') {
      setAnchorDate((d) => addIsoDays(d, -7));
    } else {
      setAnchorDate((d) => addIsoDays(d, -14));
    }
  }

  function handleNext() {
    if (viewMode === 'month') {
      setMonthYm((m) => shiftMonthYm(m, 1));
    } else if (viewMode === 'week') {
      setAnchorDate((d) => addIsoDays(d, 7));
    } else {
      setAnchorDate((d) => addIsoDays(d, 14));
    }
  }

  function handleToday() {
    setMonthYm(logicalToday.slice(0, 7));
    setAnchorDate(logicalToday);
    setSelectedDate(logicalToday);
  }

  function renderDayItems(dateStr: string) {
    const bucket = filteredItemsByDate.get(dateStr) ?? {
      unified: [],
      recurring: [],
      external: [],
    };
    const { activeTimeOffs, blocks } = getSchedulesForDate(dateStr);
    const hasAny =
      bucket.unified.length > 0 ||
      bucket.recurring.length > 0 ||
      bucket.external.length > 0 ||
      (activeLayers.time_off && activeTimeOffs.length > 0);

    if (!hasAny) {
      return (
        <EmptyState
          title="Dia livre"
          description={
            blocks.some((b) => b.type === 'work')
              ? 'Apenas blocos fixos de horário configurados.'
              : 'Nenhum evento ou rotina agendada para este dia.'
          }
        />
      );
    }

    return (
      <div className={styles.itemList}>
        {activeLayers.time_off
          ? activeTimeOffs.map((tf) => (
              <div key={tf.id} className={`${styles.itemRow} ${styles.toneAmber}`}>
                <div className={styles.itemMainWrap}>
                  <div className={styles.itemBody}>
                    <span className={styles.itemTitle}>{tf.title}</span>
                    <span className={styles.itemMeta}>
                      <span className={styles.badge}>{TIME_OFF_KIND_LABELS[tf.kind]}</span>
                      {tf.pauseStreak ? (
                        <span className={styles.badge}>Protege ofensiva</span>
                      ) : null}
                      {!tf.unavailableForInara ? (
                        <span className={styles.badge}>Disponível p/ Inara</span>
                      ) : (
                        <span className={`${styles.badge} ${styles.badgeBusy}`}>
                          Ausente p/ Inara
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            ))
          : null}

        {bucket.recurring.map((occ) => {
          const isDone = occ.occurrenceStatus === 'done';
          const gcalUrl = buildGoogleCalendarTemplateUrl({
            title: occ.title,
            date: occ.occurrenceDate,
            startTime: occ.startTime,
            endTime: occ.endTime,
            details: occ.notes || 'Rotina do Unnamed Hub',
          });
          return (
            <div
              key={occ.occurrenceKey}
              className={`${styles.itemRow} ${getToneBorderClass(occ.categoryColor)}`}
            >
              <div className={styles.itemMainWrap}>
                {occ.isActionable ? (
                  <button
                    type="button"
                    className={`${styles.checkBtn} ${isDone ? styles.checkBtnDone : ''}`}
                    onClick={() => void handleToggleOccurrence(occ)}
                    aria-label={isDone ? `Desmarcar ${occ.title}` : `Concluir ${occ.title}`}
                  >
                    {isDone ? <Check size={14} strokeWidth={2.5} /> : null}
                  </button>
                ) : null}
                <div className={styles.itemBody}>
                  <span className={`${styles.itemTitle} ${isDone ? styles.itemTitleDone : ''}`}>
                    {occ.title}
                  </span>
                  <span className={styles.itemMeta}>
                    {occ.startTime ? (
                      <span>
                        {occ.startTime}
                        {occ.endTime ? `–${occ.endTime}` : ''}
                      </span>
                    ) : (
                      <span>Dia todo</span>
                    )}
                    {occ.categoryName ? <span className={styles.badge}>{occ.categoryName}</span> : null}
                    {occ.recurrenceType !== 'none' ? (
                      <span className={styles.badge}>
                        {RECURRENCE_TYPE_LABELS[occ.recurrenceType]}
                      </span>
                    ) : null}
                    {occ.blocksInara ? (
                      <span className={`${styles.badge} ${styles.badgeBusy}`}>Bloqueia Inara</span>
                    ) : null}
                  </span>
                </div>
              </div>
              <div className={styles.itemActions}>
                <a
                  href={gcalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.miniActionLink}
                  title="Abrir no Google Agenda"
                  aria-label="Abrir no Google Agenda"
                >
                  <ExternalLink size={14} strokeWidth={1.75} />
                </a>
                <button
                  type="button"
                  className={styles.miniActionBtn}
                  onClick={() => void handleDeleteRecurring(occ.itemId)}
                  title="Excluir rotina"
                  aria-label={`Excluir ${occ.title}`}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          );
        })}

        {bucket.external.map((ext) => (
          <div key={ext.id} className={`${styles.itemRow} ${styles.tonePlum}`}>
            <div className={styles.itemMainWrap}>
              <div className={styles.itemBody}>
                <span className={styles.itemTitle}>{ext.title}</span>
                <span className={styles.itemMeta}>
                  <span className={styles.badge}>Google Agenda</span>
                  {ext.isAllDay ? (
                    <span>Dia todo</span>
                  ) : (
                    <span>
                      {ext.startTime}
                      {ext.endTime ? `–${ext.endTime}` : ''}
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>
        ))}

        {bucket.unified.map((item) => {
          const isInaraTask = item.source === 'inara_task' && Boolean(item.taskId);
          const gcalUrl = buildGoogleCalendarTemplateUrl({
            title: item.title,
            date: item.date,
            startTime: item.time ?? null,
            details: item.subtitle,
          });
          return (
            <div key={item.id} className={`${styles.itemRow} ${getToneBorderClass(item.tone)}`}>
              <div className={styles.itemMainWrap}>
                {isInaraTask ? (
                  <button
                    type="button"
                    className={`${styles.checkBtn} ${item.completed ? styles.checkBtnDone : ''}`}
                    disabled={togglingTaskId === item.taskId}
                    onClick={() => void handleToggleInaraTask(item)}
                    aria-label={
                      item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`
                    }
                  >
                    {item.completed ? <Check size={14} strokeWidth={2.5} /> : null}
                  </button>
                ) : null}
                <Link href={item.href} className={styles.itemBody}>
                  <span
                    className={`${styles.itemTitle} ${item.completed ? styles.itemTitleDone : ''}`}
                  >
                    {item.title}
                  </span>
                  <span className={styles.itemMeta}>
                    {item.time ? <span>{item.time}</span> : null}
                    {item.subtitle ? <span>{item.subtitle}</span> : null}
                  </span>
                </Link>
              </div>
              <div className={styles.itemActions}>
                <a
                  href={gcalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.miniActionLink}
                  title="Abrir no Google Agenda"
                  aria-label="Abrir no Google Agenda"
                >
                  <ExternalLink size={14} strokeWidth={1.75} />
                </a>
                {item.editable ? (
                  <button
                    type="button"
                    className={styles.miniActionBtn}
                    onClick={() => void handleDeleteLegacyEvent(item.id)}
                    title="Excluir compromisso"
                    aria-label={`Excluir ${item.title}`}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const periodHeading =
    viewMode === 'month'
      ? formatMonthLabelPt(monthYm)
      : viewMode === 'week'
      ? `${formatShortBrDay(weekDates[0])} – ${formatShortBrDay(weekDates[6])}`
      : `Próximos 14 dias`;

  return (
    <>
      <PageHeader
        title="Super Calendário"
        subtitle="Mês, semana, rotinas recorrentes e Google Agenda"
      />

      <div className={styles.page}>
        <div className={styles.topBar}>
          <div className={styles.monthRow}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handlePrev}
              aria-label="Período anterior"
            >
              <ChevronLeft size={18} strokeWidth={1.75} />
            </button>
            <h2 className={styles.monthTitle}>{periodHeading}</h2>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleNext}
              aria-label="Próximo período"
            >
              <ChevronRight size={18} strokeWidth={1.75} />
            </button>
            <Button size="sm" variant="secondary" onClick={handleToday}>
              Hoje
            </Button>
          </div>

          <div className={styles.navActions}>
            <div className={styles.viewSwitcher} role="tablist" aria-label="Modo de visualização">
              {([
                { key: 'month', label: 'Mês' },
                { key: 'week', label: 'Semana' },
                { key: 'agenda', label: 'Agenda' },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.key}
                  className={`${styles.viewTab} ${viewMode === tab.key ? styles.viewTabActive : ''}`}
                  onClick={() => setViewMode(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Link href="/ajustes/calendario" className={styles.linkBtn}>
              <Settings2 size={15} strokeWidth={1.75} />
              <span>Horários &amp; .ics</span>
            </Link>

            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setToStart(selectedDate);
                setToEnd(selectedDate);
                setTimeOffOpen(true);
              }}
            >
              + Férias/Folga
            </Button>

            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setNewStartDate(selectedDate);
                setNewItemOpen(true);
              }}
            >
              <Plus size={15} strokeWidth={2} />
              <span>Novo item</span>
            </Button>
          </div>
        </div>

        <div className={styles.layersToolbar}>
          <div className={styles.layersWrap} ref={layersWrapRef}>
            <button
              type="button"
              className={`${styles.layersBtn} ${layersOpen ? styles.layersBtnOpen : ''}`}
              aria-expanded={layersOpen}
              onClick={() => setLayersOpen((v) => !v)}
            >
              <Layers size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Camadas ({activeLayerCount})</span>
            </button>
            {selectedCategoryId !== 'all' ? (
              <span className={styles.layersActiveHint}>
                Categoria:{' '}
                {categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Filtrada'}
              </span>
            ) : null}

            {layersOpen ? (
              <div className={styles.layersPopover} role="dialog" aria-label="Filtros de camadas">
                <div className={styles.layersPopoverHead}>
                  <span className={styles.filterLabel}>Camadas visíveis</span>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => setLayersOpen(false)}
                    aria-label="Fechar filtros"
                  >
                    <X size={15} strokeWidth={2} />
                  </button>
                </div>

                <div className={styles.layersPresets}>
                  <button
                    type="button"
                    className={styles.presetBtn}
                    onClick={() => applyLayerPreset('all')}
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    className={styles.presetBtn}
                    onClick={() => applyLayerPreset('essentials')}
                  >
                    Essenciais
                  </button>
                  <button
                    type="button"
                    className={styles.presetBtn}
                    onClick={() => applyLayerPreset('none')}
                  >
                    Limpar
                  </button>
                </div>

                <div className={styles.layersToggleGrid}>
                  {LAYER_META.map((layer) => {
                    const on = activeLayers[layer.key];
                    return (
                      <button
                        key={layer.key}
                        type="button"
                        className={`${styles.layerToggleItem} ${on ? styles.layerToggleOn : ''}`}
                        aria-pressed={on}
                        onClick={() => toggleLayer(layer.key)}
                      >
                        <span className={styles.layerCheck} aria-hidden="true">
                          {on ? <Check size={11} strokeWidth={3} /> : null}
                        </span>
                        <span>{layer.label}</span>
                      </button>
                    );
                  })}
                </div>

                {categories.length > 0 ? (
                  <div>
                    <Select
                      id="cal-cat-filter"
                      label="Categoria"
                      value={selectedCategoryId}
                      onChange={(e) => setSelectedCategoryId(e.target.value)}
                    >
                      <option value="all">Todas as categorias</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {error ? <p className={styles.error}>{error}</p> : null}
        {feedback ? <p className={styles.note}>{feedback}</p> : null}

        {loading && !hasLoadedOnce ? (
          <HubLoadingScreen variant="panel" label="Carregando calendário..." onRetry={() => void loadCalendar()} />
        ) : viewMode === 'month' ? (
          <div className={styles.gridLayout}>
            <div className={styles.calendarCard}>
              <div className={styles.dowRow}>
                {DOW_LABELS.map((d) => (
                  <div key={d} className={styles.dowCell}>
                    {d}
                  </div>
                ))}
              </div>
              <div className={styles.cellsGrid}>
                {monthCells.map((cell) => {
                  const bucket = filteredItemsByDate.get(cell.date);
                  const { activeTimeOffs } = getSchedulesForDate(cell.date);
                  const streakState = dayStatusMap[cell.date];
                  const isToday = cell.date === logicalToday;
                  const isSelected = cell.date === selectedDate;

                  const dots: string[] = [];
                  for (const r of (bucket?.recurring ?? []).slice(0, 3)) {
                    dots.push(getDotColorClass(r.categoryColor));
                  }
                  for (const u of (bucket?.unified ?? []).slice(0, 3)) {
                    if (u.tone === 'green') dots.push(styles.dotGreen);
                    else if (u.tone === 'ochre') dots.push(styles.dotOchre);
                    else if (u.tone === 'red') dots.push(styles.dotRed);
                    else dots.push(styles.dotPrimary);
                  }
                  if ((bucket?.external.length ?? 0) > 0) dots.push(styles.dotPlum);

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      className={`${styles.dayCell} ${!cell.inCurrentMonth ? styles.dayCellMuted : ''} ${
                        activeLayers.time_off && activeTimeOffs.length > 0 ? styles.dayCellTimeOff : ''
                      } ${isToday ? styles.dayCellToday : ''} ${
                        isSelected ? styles.dayCellSelected : ''
                      }`}
                      onClick={() => setSelectedDate(cell.date)}
                    >
                      <span className={styles.dayNumRow}>
                        <span className={styles.dayNum}>{cell.day}</span>
                        {streakState === 'ideal' ? (
                          <span className={styles.streakMarkIdeal} title="Dia Estrela">
                            ★
                          </span>
                        ) : streakState === 'floor' ? (
                          <span className={styles.streakMarkFloor} title="Piso batido" />
                        ) : streakState === 'protected_time_off' ? (
                          <span
                            className={styles.streakMarkProtected}
                            title="Protegido (Férias/Folga)"
                          >
                            ●
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.dotsRow}>
                        {dots.slice(0, 4).map((cls, idx) => (
                          <span key={`${cell.date}-${idx}`} className={`${styles.dot} ${cls}`} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className={styles.legend}>
                <span className={styles.legendItem}>
                  <span className={styles.streakMarkIdeal}>★</span> Dia Estrela
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.streakMarkFloor} /> Piso batido
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.streakMarkProtected}>●</span> Protegido (Férias/Folga)
                </span>
                <span className={styles.legendItem}>
                  <span className={`${styles.dot} ${styles.dotPlum}`} /> Google Agenda
                </span>
              </div>
            </div>

            <aside className={styles.dayPanel}>
              <div className={styles.dayPanelHeader}>
                <h3 className={styles.dayPanelTitle}>{formatBrDate(selectedDate)}</h3>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setNewStartDate(selectedDate);
                    setNewItemOpen(true);
                  }}
                >
                  + Neste dia
                </Button>
              </div>
              {renderDayItems(selectedDate)}
            </aside>
          </div>
        ) : viewMode === 'week' ? (
          <div className={styles.weekGrid}>
            {weekDates.map((dateStr) => {
              const dow = getWeekdayOfIsoDate(dateStr);
              const { activeTimeOffs, blocks } = getSchedulesForDate(dateStr);
              const bucket = filteredItemsByDate.get(dateStr);
              const isToday = dateStr === logicalToday;

              return (
                <div
                  key={dateStr}
                  className={`${styles.weekCol} ${isToday ? styles.weekColToday : ''}`}
                >
                  <div className={styles.weekColHead}>
                    <span className={styles.weekDayName}>{DOW_LABELS[dow]}</span>
                    <span className={styles.weekDayNum}>{formatShortBrDay(dateStr)}</span>
                  </div>

                  {activeLayers.time_off
                    ? activeTimeOffs.map((tf) => (
                        <div key={tf.id} className={`${styles.schedBand} ${styles.schedBandTimeOff}`}>
                          <strong>{tf.title}</strong>
                          <span>{TIME_OFF_KIND_LABELS[tf.kind]}</span>
                        </div>
                      ))
                    : null}

                  {blocks.map((blk, i) => (
                    <div
                      key={`${dateStr}-b-${i}`}
                      className={`${styles.schedBand} ${
                        blk.type === 'sleep' ? styles.schedBandSleep : styles.schedBandWork
                      }`}
                    >
                      <strong>{blk.label}</strong>
                      <span>{blk.range}</span>
                    </div>
                  ))}

                  {(bucket?.recurring ?? []).map((occ) => (
                    <div
                      key={occ.occurrenceKey}
                      className={`${styles.weekMiniItem} ${
                        occ.occurrenceStatus === 'done' ? styles.weekMiniDone : ''
                      }`}
                    >
                      <strong>{occ.title}</strong>
                      <span className={styles.weekMiniTime}>
                        {occ.startTime ?? 'Dia todo'}
                        {occ.categoryName ? ` · ${occ.categoryName}` : ''}
                      </span>
                    </div>
                  ))}

                  {(bucket?.external ?? []).map((ext) => (
                    <div key={ext.id} className={styles.weekMiniItem}>
                      <strong>{ext.title}</strong>
                      <span className={styles.weekMiniTime}>
                        {ext.isAllDay ? 'Google · Dia todo' : `Google · ${ext.startTime ?? ''}`}
                      </span>
                    </div>
                  ))}

                  {(bucket?.unified ?? []).map((item) => (
                    <div
                      key={item.id}
                      className={`${styles.weekMiniItem} ${item.completed ? styles.weekMiniDone : ''}`}
                    >
                      <strong>{item.title}</strong>
                      <span className={styles.weekMiniTime}>{item.time ?? item.filterBucket}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div className={styles.agendaGroupList}>
            {agendaDates.map((dateStr) => {
              const dow = getWeekdayOfIsoDate(dateStr);
              const bucket = filteredItemsByDate.get(dateStr);
              const { activeTimeOffs } = getSchedulesForDate(dateStr);
              const count =
                (bucket?.unified.length ?? 0) +
                (bucket?.recurring.length ?? 0) +
                (bucket?.external.length ?? 0) +
                (activeLayers.time_off ? activeTimeOffs.length : 0);
              if (count === 0 && dateStr !== logicalToday) return null;

              return (
                <div key={dateStr} className={styles.agendaGroup}>
                  <h3 className={styles.agendaDateTitle}>
                    <span>
                      {DOW_LABELS[dow]}, {formatBrDate(dateStr)}
                    </span>
                    {dateStr === logicalToday ? <span className={styles.badge}>Hoje</span> : null}
                  </h3>
                  {renderDayItems(dateStr)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Sheet
        open={newItemOpen}
        onClose={() => setNewItemOpen(false)}
        title="Novo compromisso ou rotina"
      >
        <form className={styles.form} onSubmit={(e) => void handleCreateItem(e)}>
          <Input
            label="Título"
            placeholder="Ex.: Emitir NF mensal, Trocar campanha..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            required
          />

          <div className={styles.formRow2}>
            <Input
              label="Data inicial"
              type="date"
              value={newStartDate}
              onChange={(e) => setNewStartDate(e.target.value)}
              required
            />
            <Input
              label="Data final (opcional)"
              type="date"
              value={newEndDate}
              onChange={(e) => setNewEndDate(e.target.value)}
            />
          </div>

          <div className={styles.formRow2}>
            <Input
              label="Hora início (opcional)"
              type="time"
              value={newStartTime}
              onChange={(e) => setNewStartTime(e.target.value)}
            />
            <Input
              label="Hora fim (opcional)"
              type="time"
              value={newEndTime}
              onChange={(e) => setNewEndTime(e.target.value)}
            />
          </div>

          <div className={styles.formRow2}>
            <Select
              label="Recorrência"
              value={newRecurrenceType}
              onChange={(e) => setNewRecurrenceType(e.target.value as RecurrenceType)}
            >
              {(Object.keys(RECURRENCE_TYPE_LABELS) as RecurrenceType[]).map((key) => (
                <option key={key} value={key}>
                  {RECURRENCE_TYPE_LABELS[key]}
                </option>
              ))}
            </Select>

            <Select
              label="Categoria"
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
            >
              <option value="">Sem categoria</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>

          {newRecurrenceType === 'weekly' ? (
            <div>
              <span className={styles.fieldLabel}>Dias da semana</span>
              <div className={styles.weekdayRow}>
                {DOW_SHORT.map((lbl, idx) => {
                  const active = newRecurrenceDays.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`${styles.weekdayChip} ${active ? styles.weekdayChipActive : ''}`}
                      onClick={() =>
                        setNewRecurrenceDays((prev) =>
                          prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                        )
                      }
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {newRecurrenceType === 'monthly_day' ? (
            <Input
              label="Dia do mês (1–31, ajusta em meses curtos)"
              type="number"
              min={1}
              max={31}
              value={newDayOfMonth}
              onChange={(e) => setNewDayOfMonth(e.target.value)}
            />
          ) : null}

          <Toggle
            checked={newActionable}
            onChange={setNewActionable}
            label="Acionável (checklist por ocorrência)"
            description="Permite marcar como concluído sem apagar os próximos meses."
          />

          <Toggle
            checked={newBlocksInara}
            onChange={setNewBlocksInara}
            label="Ocupado / bloqueia alertas da Inara"
            description="Exibe seu status como Ocupado neste horário para a casa."
          />

          {authUser?.inHousehold ? (
            <Toggle
              checked={newIsHousehold}
              onChange={setNewIsHousehold}
              label="Compartilhar com a casa (Inara)"
            />
          ) : null}

          <div>
            <label className={styles.fieldLabel} htmlFor="cal-new-notes">
              Observações (opcional)
            </label>
            <textarea
              id="cal-new-notes"
              className={styles.textarea}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Detalhes, link ou instrução rápida..."
            />
          </div>

          <Button type="submit" variant="primary" fullWidth disabled={savingItem}>
            {savingItem ? 'Salvando...' : 'Salvar no Super Calendário'}
          </Button>
        </form>
      </Sheet>

      <Sheet
        open={timeOffOpen}
        onClose={() => setTimeOffOpen(false)}
        title="Registrar Férias, Folga ou Ausência"
      >
        <form className={styles.form} onSubmit={(e) => void handleCreateTimeOff(e)}>
          <Input
            label="Título"
            placeholder="Ex.: Folga em casa, Viagem de férias..."
            value={toTitle}
            onChange={(e) => setToTitle(e.target.value)}
            required
          />
          <Select
            label="Tipo"
            value={toKind}
            onChange={(e) => setToKind(e.target.value as TimeOffKind)}
          >
            {(Object.keys(TIME_OFF_KIND_LABELS) as TimeOffKind[]).map((k) => (
              <option key={k} value={k}>
                {TIME_OFF_KIND_LABELS[k]}
              </option>
            ))}
          </Select>
          <div className={styles.formRow2}>
            <Input
              label="Início"
              type="date"
              value={toStart}
              onChange={(e) => setToStart(e.target.value)}
              required
            />
            <Input
              label="Fim"
              type="date"
              value={toEnd}
              onChange={(e) => setToEnd(e.target.value)}
              required
            />
          </div>
          <Toggle
            checked={toHideWork}
            onChange={setToHideWork}
            label="Ocultar blocos de expediente"
          />
          <Toggle
            checked={toPauseStreak}
            onChange={setToPauseStreak}
            label="Proteger ofensiva sem gastar escudo"
            description="Mantém sua sequência protegida nesses dias."
          />
          <p className={styles.itemMeta}>
            {getDefaultUnavailableForInara(toKind)
              ? 'Na Inara: marcado automaticamente como Ausente / Indisponível.'
              : 'Na Inara: como você está em casa, continua como Disponível para alertas.'}
          </p>
          <Button type="submit" variant="primary" fullWidth disabled={savingTo}>
            {savingTo ? 'Salvando...' : 'Salvar período'}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
