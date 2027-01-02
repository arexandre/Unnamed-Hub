'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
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

const DOW_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function dotClass(token: CalendarCategoryColorToken): string {
  switch (token) {
    case 'green': return styles.dotGreen;
    case 'red': return styles.dotRed;
    case 'amber': return styles.dotAmber;
    case 'plum': return styles.dotPlum;
    case 'ink': return styles.dotInk;
    default: return styles.dotCobalt;
  }
}

interface FeedDto {
  exportEnabled: boolean;
  exportUrl: string;
  googleImportUrl: string;
  lastSyncedAt: string | null;
  lastSyncError: string;
}

export function SettingsCalendarioView() {
  const { authUser, authLoaded, isModuleAllowed } = useSession();

  const [schedules, setSchedules] = useState<AvailabilityScheduleInput[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOffInput[]>([]);
  const [categories, setCategories] = useState<CalendarCategoryDto[]>([]);
  const [feed, setFeed] = useState<FeedDto | null>(null);
  const [importUrlDraft, setImportUrlDraft] = useState('');

  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'err'>('ok');

  // Schedule form
  const [schedType, setSchedType] = useState<AvailabilityBlockType>('work');
  const [schedLabel, setSchedLabel] = useState('');
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('18:00');
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);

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

  if (authLoaded && authUser?.role !== 'full_user') {
    return (
      <>
        <PageHeader title="Calendário & Horários" backHref="/ajustes" />
        <div className={styles.page}>
          <EmptyState
            title="Disponível apenas para contas pessoais"
            description="Troque para seu perfil pessoal para configurar sono, expediente e Google Agenda."
          />
        </div>
      </>
    );
  }

  async function handleAddSchedule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/calendar/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        blockType: schedType,
        label: schedLabel.trim() || (schedType === 'sleep' ? 'Sono' : 'Expediente'),
        startTime: schedStart,
        endTime: schedEnd,
        daysOfWeek: schedDays,
      }),
    });
    const json = (await res.json()) as { ok: boolean; error?: string };
    if (!res.ok || !json.ok) {
      show(json.error ?? 'Erro ao salvar bloco.', 'err');
      return;
    }
    setSchedLabel('');
    show('Bloco de horário salvo.');
    await loadAll();
  }

  async function handleDeleteSchedule(id: string) {
    await fetch(`/api/calendar/availability?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    show('Bloco removido.');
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

  return (
    <>
      <PageHeader
        title="Calendário, Horários & .ics"
        subtitle="Sono, expediente, férias/folgas, categorias e Google Agenda"
        backHref="/ajustes"
      />

      <div className={styles.page}>
        {feedback ? (
          <p className={feedbackTone === 'ok' ? styles.feedbackOk : styles.feedbackErr}>
            {feedback}
          </p>
        ) : null}

        {/* 1. Sono & Expediente */}
        <Card>
          <div className={styles.cardBody}>
            <SectionHeader title="1. Sono & Expediente" />
            <p className={styles.muted}>
              Apenas blocos de <strong>sono</strong>, <strong>expediente</strong> e compromissos
              marcados como ocupados pausam os alertas da Inara. Não existe bloco de descanso/lazer.
            </p>
            <form onSubmit={(e) => void handleAddSchedule(e)} className={styles.form}>
              <div className={styles.row2}>
                <Select
                  id="set-sched-type"
                  label="Tipo de bloco"
                  value={schedType}
                  onChange={(e) => setSchedType(e.target.value as AvailabilityBlockType)}
                >
                  <option value="work">Expediente</option>
                  <option value="sleep">Sono (suporta virada da meia-noite)</option>
                </Select>
                <Input
                  id="set-sched-label"
                  label="Rótulo"
                  placeholder={schedType === 'sleep' ? 'Sono' : 'Expediente Manhã'}
                  value={schedLabel}
                  onChange={(e) => setSchedLabel(e.target.value)}
                />
              </div>
              <div className={styles.row2}>
                <Input
                  id="set-sched-start"
                  type="time"
                  label="Início"
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  required
                />
                <Input
                  id="set-sched-end"
                  type="time"
                  label="Fim"
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  required
                />
              </div>
              <div className={styles.weekdayRow}>
                {DOW_SHORT.map((lbl, idx) => {
                  const active = schedDays.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`${styles.weekdayChip} ${active ? styles.weekdayChipActive : ''}`}
                      onClick={() =>
                        setSchedDays((prev) =>
                          prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort()
                        )
                      }
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <Button type="submit" variant="primary">
                Adicionar bloco
              </Button>
            </form>

            <div className={styles.itemList}>
              {schedules.length === 0 ? (
                <p className={styles.muted}>Nenhum bloco cadastrado ainda.</p>
              ) : (
                schedules.map((s) => (
                  <div key={s.id} className={styles.itemRow}>
                    <div className={styles.itemInfo}>
                      <span className={styles.itemTitle}>
                        {s.label}{' '}
                        <span className={styles.badge}>
                          {s.blockType === 'sleep' ? 'Sono' : 'Expediente'}
                        </span>
                      </span>
                      <span className={styles.itemMeta}>
                        {s.startTime}–{s.endTime} · Dias:{' '}
                        {s.daysOfWeek.map((d) => DOW_SHORT[d]).join(' ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => void handleDeleteSchedule(s.id)}
                      aria-label={`Remover ${s.label}`}
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        {/* 2. Férias, Folgas & Ausências */}
        <Card>
          <div className={styles.cardBody}>
            <SectionHeader title="2. Férias, Folgas & Ausências" />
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

        {/* 3. Minhas Categorias */}
        {isModuleAllowed('calendario') ? (
          <>
            <Card>
              <div className={styles.cardBody}>
                <SectionHeader title="3. Minhas Categorias do Calendário" />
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

            {/* 4. Google Agenda (.ics) */}
            <Card>
              <div className={styles.cardBody}>
                <SectionHeader title="4. Google Agenda (.ics)" />
                <Toggle
                  checked={Boolean(feed?.exportEnabled)}
                  onChange={(checked) => void updateFeed({ exportEnabled: checked })}
                  label="Ativar feed secreto de exportação (.ics)"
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
          </>
        ) : null}
      </div>
    </>
  );
}
