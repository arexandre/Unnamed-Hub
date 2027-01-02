'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, Copy, Moon, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  formatScheduleSummaryPt,
  getDefaultUnavailableForInara,
  TIME_OFF_KIND_LABELS,
  type AvailabilityBlockType,
  type AvailabilityScheduleInput,
  type TimeOffInput,
  type TimeOffKind,
} from '@/core/calendar/availabilityEngine';
import {
  CALENDAR_CATEGORY_COLORS,
  type CalendarCategoryColorToken,
} from '@/core/calendar/recurrence';
import type { CalendarCategoryDto } from '@/core/sprint3/types';
import { formatShortDate } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Toggle } from '@/components/ui/Toggle';
import styles from './SettingsSprint6.module.scss';

type CalendarSettingsTab = 'horarios' | 'folgas' | 'categorias' | 'ics';

const TABS: { key: CalendarSettingsTab; label: string }[] = [
  { key: 'horarios', label: 'Sono & Expediente' },
  { key: 'folgas', label: 'Folgas & Ausências' },
  { key: 'categorias', label: 'Categorias' },
  { key: 'ics', label: 'Google Agenda (.ics)' },
];

const DOW_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DOW_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function isValidTab(raw: string | null): raw is CalendarSettingsTab {
  return raw === 'horarios' || raw === 'folgas' || raw === 'categorias' || raw === 'ics';
}

function dotClass(token: CalendarCategoryColorToken): string {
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

interface FeedDto {
  exportEnabled: boolean;
  exportUrl: string;
  googleImportUrl: string;
  lastSyncedAt: string | null;
  lastSyncError: string;
}

interface ScheduleDraft {
  id?: string;
  blockType: AvailabilityBlockType;
  label: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
}

export function SettingsCalendarioView({ embedded = false }: { embedded?: boolean }) {
  const { authUser, authLoaded, isModuleAllowed } = useSession();

  const [tab, setTab] = useState<CalendarSettingsTab>('horarios');
  const [schedules, setSchedules] = useState<AvailabilityScheduleInput[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOffInput[]>([]);
  const [categories, setCategories] = useState<CalendarCategoryDto[]>([]);
  const [feed, setFeed] = useState<FeedDto | null>(null);
  const [importUrlDraft, setImportUrlDraft] = useState('');

  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'err'>('ok');

  // Inline create/edit draft for Sono or Expediente
  const [draft, setDraft] = useState<ScheduleDraft | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  // Time-off form
  const [toKind, setToKind] = useState<TimeOffKind>('day_off_home');
  const [toTitle, setToTitle] = useState('');
  const [toStart, setToStart] = useState('');
  const [toEnd, setToEnd] = useState('');
  const [toHideWork, setToHideWork] = useState(true);
  const [toPauseStreak, setToPauseStreak] = useState(false);

  // Category form
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState<CalendarCategoryColorToken>('cobalt');

  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawTab = new URLSearchParams(window.location.search).get('tab');
    if (isValidTab(rawTab)) setTab(rawTab);
  }, []);

  const show = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setFeedback(msg);
    setFeedbackTone(tone);
    window.setTimeout(() => setFeedback(''), 3600);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [avRes, toRes, catRes, feedRes] = await Promise.all([
        fetch('/api/calendar/availability', { cache: 'no-store' }),
        fetch('/api/calendar/time-off', { cache: 'no-store' }),
        fetch('/api/calendar/categories', { cache: 'no-store' }),
        fetch('/api/calendar/ics/feed', { cache: 'no-store' }),
      ]);
      if (avRes.ok) {
        const d = (await avRes.json()) as { schedules?: AvailabilityScheduleInput[] };
        setSchedules(d.schedules ?? []);
      }
      if (toRes.ok) {
        const d = (await toRes.json()) as { timeOff?: TimeOffInput[] };
        setTimeOff(d.timeOff ?? []);
      }
      if (catRes.ok) {
        const d = (await catRes.json()) as { categories?: CalendarCategoryDto[] };
        setCategories(d.categories ?? []);
      }
      if (feedRes.ok) {
        const d = (await feedRes.json()) as { feed?: FeedDto };
        if (d.feed) {
          setFeed(d.feed);
          setImportUrlDraft(d.feed.googleImportUrl);
        }
      }
    } catch {
      show('Sem conexão ao carregar configurações do calendário.', 'err');
    }
  }, [show]);

  useEffect(() => {
    if (authLoaded && authUser?.role === 'full_user') {
      void loadAll();
    }
  }, [authLoaded, authUser?.role, loadAll]);

  function openNewDraft(blockType: AvailabilityBlockType) {
    setDraft({
      blockType,
      label: '',
      startTime: blockType === 'sleep' ? '23:00' : '08:00',
      endTime: blockType === 'sleep' ? '07:00' : '18:00',
      daysOfWeek: blockType === 'sleep' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5],
    });
  }

  function openEditDraft(sched: AvailabilityScheduleInput) {
    setDraft({
      id: sched.id,
      blockType: sched.blockType,
      label: sched.label,
      startTime: sched.startTime,
      endTime: sched.endTime,
      daysOfWeek: [...sched.daysOfWeek].sort((a, b) => a - b),
    });
  }

  function toggleDraftDay(dayIdx: number) {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.daysOfWeek.includes(dayIdx);
      const nextDays = exists
        ? prev.daysOfWeek.filter((d) => d !== dayIdx)
        : [...prev.daysOfWeek, dayIdx].sort((a, b) => a - b);
      return { ...prev, daysOfWeek: nextDays };
    });
  }

  async function handleSaveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || savingDraft) return;
    if (draft.daysOfWeek.length === 0) {
      show('Escolha pelo menos um dia da semana.', 'err');
      return;
    }
    setSavingDraft(true);
    try {
      const defaultLabel = draft.blockType === 'sleep' ? 'Sono' : 'Expediente';
      const isEdit = Boolean(draft.id);
      const res = await fetch('/api/calendar/availability', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? {
                id: draft.id,
                label: draft.label.trim() || defaultLabel,
                startTime: draft.startTime,
                endTime: draft.endTime,
                daysOfWeek: draft.daysOfWeek,
              }
            : {
                blockType: draft.blockType,
                label: draft.label.trim() || defaultLabel,
                startTime: draft.startTime,
                endTime: draft.endTime,
                daysOfWeek: draft.daysOfWeek,
              }
        ),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao salvar horário.', 'err');
        return;
      }
      setDraft(null);
      show(isEdit ? 'Horário atualizado.' : 'Horário adicionado.');
      await loadAll();
    } catch {
      show('Sem conexão ao salvar horário.', 'err');
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleToggleScheduleActive(sched: AvailabilityScheduleInput, nextActive: boolean) {
    try {
      const res = await fetch('/api/calendar/availability', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sched.id, isActive: nextActive }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Erro ao atualizar status do horário.', 'err');
        return;
      }
      setSchedules((prev) =>
        prev.map((item) => (item.id === sched.id ? { ...item, isActive: nextActive } : item))
      );
      show(nextActive ? 'Horário ativado.' : 'Horário pausado.');
    } catch {
      show('Sem conexão ao atualizar horário.', 'err');
    }
  }

  async function handleDeleteSchedule(id: string) {
    await fetch(`/api/calendar/availability?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (draft?.id === id) setDraft(null);
    show('Horário removido.');
    await loadAll();
  }

  async function handleAddTimeOff(e: React.FormEvent) {
    e.preventDefault();
    if (!toStart) return;
    const res = await fetch('/api/calendar/time-off', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: toKind,
        title: toTitle.trim() || TIME_OFF_KIND_LABELS[toKind],
        startDate: toStart,
        endDate: toEnd || toStart,
        hideWorkBlocks: toHideWork,
        pauseStreak: toPauseStreak,
        unavailableForInara: getDefaultUnavailableForInara(toKind),
      }),
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !json.ok) {
      show(json.error ?? 'Erro ao salvar período.', 'err');
      return;
    }
    setToTitle('');
    show('Período de férias/folga salvo.');
    await loadAll();
  }

  async function handleDeleteTimeOff(id: string) {
    await fetch(`/api/calendar/time-off?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    show('Período removido.');
    await loadAll();
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    const res = await fetch('/api/calendar/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: catName.trim(), colorToken: catColor }),
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !json.ok) {
      show(json.error ?? 'Erro ao criar categoria.', 'err');
      return;
    }
    setCatName('');
    show('Categoria criada.');
    await loadAll();
  }

  async function handleDeleteCategory(id: string) {
    await fetch(`/api/calendar/categories?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    show('Categoria removida.');
    await loadAll();
  }

  async function updateFeed(patch: {
    exportEnabled?: boolean;
    regenerateToken?: boolean;
    googleImportUrl?: string;
  }) {
    const res = await fetch('/api/calendar/ics/feed', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const json = (await res.json()) as { ok: boolean; feed?: FeedDto; error?: string };
    if (!res.ok || !json.ok) {
      show(json.error ?? 'Erro ao atualizar feed .ics.', 'err');
      return;
    }
    if (json.feed) {
      setFeed(json.feed);
      setImportUrlDraft(json.feed.googleImportUrl);
    }
    show(patch.regenerateToken ? 'Link secreto regenerado.' : 'Configuração .ics salva.');
  }

  async function handleSyncGoogle() {
    setSyncing(true);
    try {
      const res = await fetch('/api/calendar/ics/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ googleImportUrl: importUrlDraft }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        importedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        show(json.error ?? 'Falha ao sincronizar Google Agenda.', 'err');
        await loadAll();
        return;
      }
      show(`Sincronizado: ${json.importedCount ?? 0} evento(s) importado(s).`);
      await loadAll();
    } catch {
      show('Sem conexão ao sincronizar.', 'err');
    } finally {
      setSyncing(false);
    }
  }

  function renderScheduleCard(blockType: AvailabilityBlockType) {
    const isSleep = blockType === 'sleep';
    const items = schedules.filter((s) => s.blockType === blockType);
    const activeItems = items.filter((s) => s.isActive);
    const summaryText =
      activeItems.length === 0
        ? 'Nenhum horário configurado'
        : activeItems.map((s) => formatScheduleSummaryPt(s)).join(' · ');
    const isDraftOpenForCard = draft?.blockType === blockType;

    return (
      <Card key={blockType}>
        <div className={styles.cardBody}>
          <div className={styles.scheduleCardHead}>
            <div className={styles.scheduleTitleGroup}>
              <span className={styles.scheduleIconBox} aria-hidden="true">
                {isSleep ? <Moon size={19} strokeWidth={1.75} /> : <Briefcase size={19} strokeWidth={1.75} />}
              </span>
              <div>
                <h3 className={styles.scheduleHeading}>
                  {isSleep ? 'Horário de Sono' : 'Expediente / Trabalho'}
                </h3>
                <p className={styles.scheduleSummaryText}>{summaryText}</p>
              </div>
            </div>
          </div>

          <p className={styles.muted}>
            Usado para pausar alertas e organizar seu dia sem cobranças fora de hora.
          </p>

          {items.length > 0 ? (
            <div className={styles.itemList}>
              {items.map((sched) => {
                const editingThis = draft?.id === sched.id;
                return (
                  <div
                    key={sched.id}
                    className={`${styles.shiftCard} ${!sched.isActive ? styles.shiftCardInactive : ''}`}
                  >
                    <div className={styles.shiftRowTop}>
                      <div className={styles.itemInfo}>
                        <span className={styles.itemTitle}>
                          {formatScheduleSummaryPt(sched)}
                        </span>
                        <span className={styles.itemMeta}>
                          {sched.label && sched.label !== (isSleep ? 'Sono' : 'Expediente')
                            ? `${sched.label} · `
                            : ''}
                          {sched.isActive ? 'Ativo' : 'Pausado'}
                        </span>
                      </div>
                      <div className={styles.shiftControls}>
                        <button
                          type="button"
                          className={styles.editIconBtn}
                          onClick={() => openEditDraft(sched)}
                          aria-label={`Editar ${sched.label}`}
                          title="Editar turno"
                        >
                          <Pencil size={14} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => void handleDeleteSchedule(sched.id)}
                          aria-label={`Remover ${sched.label}`}
                          title="Remover turno"
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    <Toggle
                      checked={sched.isActive}
                      onChange={(checked) => void handleToggleScheduleActive(sched, checked)}
                      label={sched.isActive ? 'Horário ativo' : 'Horário pausado'}
                    />

                    {editingThis && draft ? (
                      <form onSubmit={(e) => void handleSaveDraft(e)} className={styles.shiftFormBox}>
                        <div className={styles.weekdayRow} role="group" aria-label="Dias da semana">
                          {DOW_SHORT.map((lbl, idx) => {
                            const active = draft.daysOfWeek.includes(idx);
                            return (
                              <button
                                key={idx}
                                type="button"
                                aria-pressed={active}
                                aria-label={DOW_NAMES[idx]}
                                className={`${styles.weekdayChip} ${active ? styles.weekdayChipActive : ''}`}
                                onClick={() => toggleDraftDay(idx)}
                              >
                                {lbl}
                              </button>
                            );
                          })}
                        </div>
                        <div className={styles.row2}>
                          <Input
                            id={`edit-start-${sched.id}`}
                            type="time"
                            label="Início"
                            value={draft.startTime}
                            onChange={(e) =>
                              setDraft((prev) => (prev ? { ...prev, startTime: e.target.value } : prev))
                            }
                            required
                          />
                          <Input
                            id={`edit-end-${sched.id}`}
                            type="time"
                            label="Fim"
                            value={draft.endTime}
                            onChange={(e) =>
                              setDraft((prev) => (prev ? { ...prev, endTime: e.target.value } : prev))
                            }
                            required
                          />
                        </div>
                        <Input
                          id={`edit-label-${sched.id}`}
                          label="Nome do turno (opcional)"
                          placeholder={isSleep ? 'Ex.: Sono principal' : 'Ex.: Turno da manhã'}
                          value={draft.label}
                          onChange={(e) =>
                            setDraft((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                          }
                        />
                        <div className={styles.actionsRow}>
                          <Button type="submit" size="sm" variant="primary" disabled={savingDraft}>
                            {savingDraft ? 'Salvando...' : 'Salvar alterações'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDraft(null)}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {isDraftOpenForCard && draft && !draft.id ? (
            <form onSubmit={(e) => void handleSaveDraft(e)} className={styles.shiftFormBox}>
              <div className={styles.weekdayRow} role="group" aria-label="Dias da semana">
                {DOW_SHORT.map((lbl, idx) => {
                  const active = draft.daysOfWeek.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={active}
                      aria-label={DOW_NAMES[idx]}
                      className={`${styles.weekdayChip} ${active ? styles.weekdayChipActive : ''}`}
                      onClick={() => toggleDraftDay(idx)}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <div className={styles.row2}>
                <Input
                  id={`new-start-${blockType}`}
                  type="time"
                  label="Início"
                  value={draft.startTime}
                  onChange={(e) =>
                    setDraft((prev) => (prev ? { ...prev, startTime: e.target.value } : prev))
                  }
                  required
                />
                <Input
                  id={`new-end-${blockType}`}
                  type="time"
                  label="Fim"
                  value={draft.endTime}
                  onChange={(e) =>
                    setDraft((prev) => (prev ? { ...prev, endTime: e.target.value } : prev))
                  }
                  required
                />
              </div>
              <Input
                id={`new-label-${blockType}`}
                label="Nome do turno (opcional)"
                placeholder={isSleep ? 'Ex.: Sono principal' : 'Ex.: Turno da manhã'}
                value={draft.label}
                onChange={(e) =>
                  setDraft((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                }
              />
              <div className={styles.actionsRow}>
                <Button type="submit" size="sm" variant="primary" disabled={savingDraft}>
                  {savingDraft ? 'Salvando...' : 'Salvar horário'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDraft(null)}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className={styles.addShiftBtn}
              onClick={() => openNewDraft(blockType)}
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" />
              <span>Adicionar turno/horário</span>
            </Button>
          )}
        </div>
      </Card>
    );
  }

  if (authLoaded && authUser?.role !== 'full_user') {
    return (
      <>
        {!embedded ? <PageHeader title="Calendário & Horários" backHref="/ajustes" /> : null}
        <div className={`${styles.page} ${embedded ? styles.pageEmbedded : ''}`}>
          <EmptyState
            title="Disponível apenas para contas pessoais"
            description="Troque para seu perfil pessoal para configurar sono, expediente e Google Agenda."
          />
        </div>
      </>
    );
  }

  return (
    <>
      {!embedded ? (
        <PageHeader
          title="Calendário & Horários"
          subtitle="Sono, expediente, férias/folgas, categorias e Google Agenda"
          backHref="/ajustes"
        />
      ) : null}

      <div className={`${styles.page} ${embedded ? styles.pageEmbedded : ''}`}>
        {feedback ? (
          <p className={feedbackTone === 'ok' ? styles.feedbackOk : styles.feedbackErr}>
            {feedback}
          </p>
        ) : null}

        <div className={styles.tabsBar} role="tablist" aria-label="Configurações de calendário">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`${styles.tabBtn} ${tab === t.key ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setTab(t.key);
                setDraft(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'horarios' ? (
          <>
            {renderScheduleCard('sleep')}
            {renderScheduleCard('work')}
          </>
        ) : null}

        {tab === 'folgas' ? (
          <Card>
            <div className={styles.cardBody}>
              <SectionHeader title="Folgas & Ausências" />
              <p className={styles.muted}>
                <strong>Folga em casa</strong> oculta o expediente, mas mantém você{' '}
                <strong>disponível para a Inara</strong>. <strong>Viagem / Atestado</strong> marca
                você como ausente.
              </p>
              <form onSubmit={(e) => void handleAddTimeOff(e)} className={styles.form}>
                <div className={styles.row2}>
                  <Select
                    id="set-to-kind"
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
                  <Input
                    id="set-to-title"
                    label="Título"
                    placeholder="Ex.: Férias em maio"
                    value={toTitle}
                    onChange={(e) => setToTitle(e.target.value)}
                  />
                </div>
                <div className={styles.row2}>
                  <Input
                    id="set-to-start"
                    type="date"
                    label="Início"
                    value={toStart}
                    onChange={(e) => setToStart(e.target.value)}
                    required
                  />
                  <Input
                    id="set-to-end"
                    type="date"
                    label="Fim"
                    value={toEnd}
                    onChange={(e) => setToEnd(e.target.value)}
                  />
                </div>
                <Toggle
                  checked={toHideWork}
                  onChange={setToHideWork}
                  label="Ocultar blocos de expediente nesse período"
                />
                <Toggle
                  checked={toPauseStreak}
                  onChange={setToPauseStreak}
                  label="Proteger ofensiva sem gastar escudo"
                />
                <Button type="submit" variant="primary">
                  Registrar período
                </Button>
              </form>

              <div className={styles.itemList}>
                {timeOff.length === 0 ? (
                  <p className={styles.muted}>Nenhuma ausência ou folga registrada.</p>
                ) : (
                  timeOff.map((t) => (
                    <div key={t.id} className={styles.itemRow}>
                      <div className={styles.itemInfo}>
                        <span className={styles.itemTitle}>
                          {t.title}{' '}
                          <span className={styles.badge}>{TIME_OFF_KIND_LABELS[t.kind]}</span>
                          {t.pauseStreak ? (
                            <span className={`${styles.badge} ${styles.badgeAmber}`}>
                              Protege ofensiva
                            </span>
                          ) : null}
                          <span
                            className={`${styles.badge} ${
                              t.unavailableForInara ? styles.badgeRed : styles.badgeGreen
                            }`}
                          >
                            {t.unavailableForInara
                              ? 'Ausente p/ Inara'
                              : 'Disponível p/ Inara'}
                          </span>
                        </span>
                        <span className={styles.itemMeta}>
                          {formatShortDate(t.startDate)} até {formatShortDate(t.endDate)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => void handleDeleteTimeOff(t.id)}
                        aria-label={`Remover ${t.title}`}
                      >
                        <Trash2 size={15} strokeWidth={1.75} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Card>
        ) : null}

        {tab === 'categorias' ? (
          isModuleAllowed('calendario') ? (
            <Card>
              <div className={styles.cardBody}>
                <SectionHeader title="Categorias do Calendário" />
                <form onSubmit={(e) => void handleAddCategory(e)} className={styles.form}>
                  <div className={styles.row2}>
                    <Input
                      id="set-cat-name"
                      label="Nome da categoria"
                      placeholder="Ex.: Fiscal/NF, Marketing, Pessoal"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      required
                    />
                    <Select
                      id="set-cat-color"
                      label="Cor"
                      value={catColor}
                      onChange={(e) => setCatColor(e.target.value as CalendarCategoryColorToken)}
                    >
                      {CALENDAR_CATEGORY_COLORS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button type="submit" variant="primary">
                    Criar categoria
                  </Button>
                </form>

                <div className={styles.itemList}>
                  {categories.length === 0 ? (
                    <p className={styles.muted}>Nenhuma categoria personalizada ainda.</p>
                  ) : (
                    categories.map((cat) => (
                      <div key={cat.id} className={styles.itemRow}>
                        <div className={styles.itemInfo}>
                          <span className={styles.itemTitle}>
                            <span className={`${styles.dot} ${dotClass(cat.colorToken)}`} />
                            {cat.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          onClick={() => void handleDeleteCategory(cat.id)}
                          aria-label={`Remover ${cat.name}`}
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Card>
          ) : (
            <EmptyState
              title="Calendário indisponível"
              description="As categorias estão ligadas ao módulo Calendário."
            />
          )
        ) : null}

        {tab === 'ics' ? (
          isModuleAllowed('calendario') ? (
            <Card>
              <div className={styles.cardBody}>
                <SectionHeader title="Google Agenda (.ics)" />
                <Toggle
                  checked={Boolean(feed?.exportEnabled)}
                  onChange={(checked) => void updateFeed({ exportEnabled: checked })}
                  label="Ativar link privado de exportação (.ics)"
                  description="Permite assinar seus compromissos, rotinas, casa e metas no Google Agenda."
                />
                {feed ? (
                  <>
                    <div className={styles.urlBox}>{feed.exportUrl}</div>
                    <div className={styles.actionsRow}>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          void navigator.clipboard?.writeText(feed.exportUrl);
                          show('Link .ics copiado.');
                        }}
                      >
                        <Copy size={14} strokeWidth={1.75} />
                        <span>Copiar link</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void updateFeed({ regenerateToken: true })}
                      >
                        <RefreshCw size={14} strokeWidth={1.75} />
                        <span>Regenerar link</span>
                      </Button>
                    </div>
                  </>
                ) : null}

                <Input
                  id="set-ics-import"
                  label="URL secreta iCal do Google Agenda (HTTPS)"
                  placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                  value={importUrlDraft}
                  onChange={(e) => setImportUrlDraft(e.target.value)}
                />
                <div className={styles.actionsRow}>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void updateFeed({ googleImportUrl: importUrlDraft })}
                  >
                    Salvar URL
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={syncing || !importUrlDraft.trim()}
                    onClick={() => void handleSyncGoogle()}
                  >
                    {syncing ? 'Sincronizando...' : 'Sincronizar agora'}
                  </Button>
                </div>
                {feed?.lastSyncedAt ? (
                  <p className={styles.muted}>
                    Última sincronização: {new Date(feed.lastSyncedAt).toLocaleString('pt-BR')}
                  </p>
                ) : null}
                {feed?.lastSyncError ? (
                  <p className={styles.feedbackErr}>{feed.lastSyncError}</p>
                ) : null}
              </div>
            </Card>
          ) : (
            <EmptyState
              title="Calendário indisponível"
              description="A sincronização com o Google Agenda está ligada ao módulo Calendário."
            />
          )
        ) : null}
      </div>
    </>
  );
}
