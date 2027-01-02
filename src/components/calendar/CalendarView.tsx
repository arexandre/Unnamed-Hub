'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  buildCalendarMonthCells,
  CALENDAR_CATEGORIES,
  CALENDAR_FILTERS,
  filterCalendarItems,
  formatMonthLabelPt,
  shiftMonthYm,
  type CalendarCategoryKey,
  type CalendarSourceFilter,
  type UnifiedCalendarItemInput,
} from '@/core/sprint3/calendar';
import type { CalendarMonthResponse } from '@/core/sprint3/types';
import { formatShortDate } from '@/core/time';
import { PageHeader } from '@/components/shell/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './CalendarView.module.scss';

const WEEKDAY_HEADS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarView() {
  const { authUser, dataVersion, notifyDataChanged } = useSession();
  const canShareHousehold = authUser?.inHousehold === true || authUser?.role === 'admin';

  const [monthYm, setMonthYm] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [logicalToday, setLogicalToday] = useState('');
  const [items, setItems] = useState<UnifiedCalendarItemInput[]>([]);
  const [dayStatusMap, setDayStatusMap] = useState<Record<string, 'ideal' | 'floor'>>({});
  const [filter, setFilter] = useState<CalendarSourceFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Event modal
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evTime, setEvTime] = useState('');
  const [evCategory, setEvCategory] = useState<CalendarCategoryKey>('pessoal');
  const [evNotes, setEvNotes] = useState('');
  const [evHousehold, setEvHousehold] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadMonth = useCallback(async (targetMonth?: string) => {
    try {
      setError('');
      const qs = targetMonth ? `?month=${encodeURIComponent(targetMonth)}` : '';
      const res = await fetch(`/api/calendar${qs}`, { cache: 'no-store' });
      const json = (await res.json()) as CalendarMonthResponse & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao carregar calendário.');
        return;
      }
      setMonthYm(json.month);
      setLogicalToday(json.logicalToday);
      setSelectedDate((prev) => prev || json.logicalToday);
      setItems(json.items ?? []);
      setDayStatusMap(json.dayStatusMap ?? {});
    } catch {
      setError('Sem conexão ao carregar calendário.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonth(monthYm || undefined);
  }, [loadMonth, dataVersion]);

  const filteredItems = useMemo(() => filterCalendarItems(items, filter), [items, filter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarItemInput[]>();
    for (const item of filteredItems) {
      const list = map.get(item.date);
      if (list) list.push(item);
      else map.set(item.date, [item]);
    }
    return map;
  }, [filteredItems]);

  const cells = useMemo(
    () => buildCalendarMonthCells(monthYm || logicalToday.slice(0, 7) || '2027-01'),
    [monthYm, logicalToday]
  );

  const dayItems = useMemo(
    () => (selectedDate ? itemsByDate.get(selectedDate) ?? [] : []),
    [itemsByDate, selectedDate]
  );

  async function goToMonth(nextYm: string) {
    setMonthYm(nextYm);
    await loadMonth(nextYm);
  }

  async function goToToday() {
    if (!logicalToday) return;
    const todayYm = logicalToday.slice(0, 7);
    setSelectedDate(logicalToday);
    if (todayYm !== monthYm) {
      await goToMonth(todayYm);
    }
  }

  function openCreate(dateOverride?: string) {
    setEditingId(null);
    setEvTitle('');
    setEvDate(dateOverride ?? selectedDate ?? logicalToday);
    setEvTime('');
    setEvCategory('pessoal');
    setEvNotes('');
    setEvHousehold(false);
    setSheetOpen(true);
  }

  function openEdit(item: UnifiedCalendarItemInput) {
    if (!item.editable) return;
    setEditingId(item.id.replace(/^cal_/, ''));
    setEvTitle(item.title);
    setEvDate(item.date);
    setEvTime(item.time ?? '');
    setEvCategory(item.category ?? 'pessoal');
    setEvNotes(item.notes ?? '');
    setEvHousehold(Boolean(item.isHousehold));
    setSheetOpen(true);
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!evTitle.trim() || !evDate || saving) return;
    setSaving(true);
    setError('');
    try {
      const url = editingId
        ? `/api/calendar/events/${encodeURIComponent(editingId)}`
        : '/api/calendar/events';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: evTitle.trim(),
          eventDate: evDate,
          startTime: evTime || null,
          category: evCategory,
          notes: evNotes.trim(),
          isHousehold: canShareHousehold ? evHousehold : false,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao salvar compromisso.');
        return;
      }
      setSheetOpen(false);
      setSelectedDate(evDate);
      await loadMonth(evDate.slice(0, 7));
      notifyDataChanged();
    } catch {
      setError('Sem conexão ao salvar compromisso.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvent(item: UnifiedCalendarItemInput) {
    const rawId = item.id.replace(/^cal_/, '');
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(rawId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await loadMonth(monthYm);
        notifyDataChanged();
      }
    } catch {
      setError('Erro ao remover compromisso.');
    }
  }

  return (
    <>
      <PageHeader
        title="Calendário"
        subtitle="Compromissos, casa, academia, leitura e metas"
        backHref="/"
        right={
          <Button size="sm" variant="primary" onClick={() => openCreate()}>
            <Plus size={15} strokeWidth={2} aria-hidden="true" />
            <span>Compromisso</span>
          </Button>
        }
      />

      <div className={styles.page}>
        <div className={styles.filterStrip} role="tablist" aria-label="Filtrar calendário">
          {CALENDAR_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`${styles.filterChip} ${filter === f.key ? styles.filterActive : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {error ? <p className={styles.errorText}>{error}</p> : null}

        <div className={styles.layoutGrid}>
          <Card compact>
            <div className={styles.monthBar}>
              <div className={styles.monthNav}>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => void goToMonth(shiftMonthYm(monthYm || '2027-01', -1))}
                  aria-label="Mês anterior"
                >
                  <ChevronLeft size={18} strokeWidth={1.75} />
                </button>
                <span className={styles.monthTitle}>
                  {formatMonthLabelPt(monthYm || logicalToday.slice(0, 7) || '2027-01')}
                </span>
                <button
                  type="button"
                  className={styles.navBtn}
                  onClick={() => void goToMonth(shiftMonthYm(monthYm || '2027-01', 1))}
                  aria-label="Próximo mês"
                >
                  <ChevronRight size={18} strokeWidth={1.75} />
                </button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => void goToToday()}>
                Hoje
              </Button>
            </div>

            <div className={styles.weekdaysRow}>
              {WEEKDAY_HEADS.map((label) => (
                <span key={label} className={styles.weekdayCell}>
                  {label}
                </span>
              ))}
            </div>

            <div className={styles.monthGrid}>
              {cells.map((cell) => {
                const list = itemsByDate.get(cell.date) ?? [];
                const isSelected = cell.date === selectedDate;
                const isToday = cell.date === logicalToday;
                const dayStatus = dayStatusMap[cell.date];
                const tones = Array.from(new Set(list.map((i) => i.tone))).slice(0, 3);
                return (
                  <button
                    key={cell.date}
                    type="button"
                    className={`${styles.dayCell} ${
                      dayStatus === 'ideal'
                        ? styles.dayCellStar
                        : dayStatus === 'floor'
                        ? styles.dayCellFloor
                        : ''
                    } ${
                      !cell.inCurrentMonth ? styles.dayCellMuted : ''
                    } ${isSelected ? styles.dayCellSelected : ''} ${
                      isToday ? styles.dayCellToday : ''
                    }`}
                    onClick={() => setSelectedDate(cell.date)}
                  >
                    {dayStatus === 'ideal' ? (
                      <span className={styles.starMark} title="Dia Estrela">★</span>
                    ) : null}
                    <span className={styles.dayNum}>{cell.day}</span>
                    <span className={styles.dotRow}>
                      {tones.map((tone) => (
                        <span
                          key={tone}
                          className={`${styles.dot} ${
                            tone === 'green'
                              ? styles.dotGreen
                              : tone === 'red'
                              ? styles.dotRed
                              : tone === 'ochre'
                              ? styles.dotOchre
                              : styles.dotPrimary
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.legend}>
              <span className={styles.legendItem}>★ Dia Estrela</span>
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotPrimary}`} />
                Pessoal / Leitura
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotOchre}`} />
                Casa
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotGreen}`} />
                Feito / Treino
              </span>
              <span className={styles.legendItem}>
                <span className={`${styles.dot} ${styles.dotRed}`} />
                Prazo de meta
              </span>
            </div>
          </Card>

          <div className={styles.agendaCol}>
            <SectionHeader
              title={
                selectedDate === logicalToday
                  ? 'Agenda de hoje'
                  : selectedDate
                  ? `Dia ${formatShortDate(selectedDate)}`
                  : 'Agenda do dia'
              }
              action={
                <Button size="sm" variant="primary" onClick={() => openCreate(selectedDate)}>
                  <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Novo</span>
                </Button>
              }
            />

            {loading ? (
              <Card>
                <p className={styles.meta}>Carregando agenda...</p>
              </Card>
            ) : dayItems.length === 0 ? (
              <EmptyState
                title="Dia livre"
                description="Nenhum registro ou compromisso nesta data para o filtro atual."
                action={
                  <Button variant="secondary" onClick={() => openCreate(selectedDate)}>
                    Adicionar compromisso
                  </Button>
                }
              />
            ) : (
              <div className={styles.list}>
                {dayItems.map((item) => (
                  <div key={item.id} className={styles.agendaRow}>
                    <span
                      className={`${styles.toneBar} ${
                        item.tone === 'green'
                          ? styles.toneGreen
                          : item.tone === 'red'
                          ? styles.toneRed
                          : item.tone === 'ochre'
                          ? styles.toneOchre
                          : styles.tonePrimary
                      }`}
                    />
                    <div className={styles.copy}>
                      <span className={styles.itemTitle}>
                        {item.time ? `${item.time} · ` : ''}
                        {item.title}
                      </span>
                      {item.subtitle ? <span className={styles.meta}>{item.subtitle}</span> : null}
                    </div>
                    <div className={styles.rowActions}>
                      {item.editable ? (
                        <>
                          <button
                            type="button"
                            className={styles.editBtn}
                            onClick={() => openEdit(item)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => void handleDeleteEvent(item)}
                            aria-label={`Remover ${item.title}`}
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        </>
                      ) : (
                        <Link
                          href={item.href}
                          className={styles.openLink}
                          aria-label={`Abrir ${item.title}`}
                        >
                          <ExternalLink size={15} strokeWidth={1.75} />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? 'Editar compromisso' : 'Novo compromisso'}
      >
        <form onSubmit={(e) => void handleSaveEvent(e)} className={styles.form}>
          <Input
            id="cal-title"
            label="Título"
            placeholder="Ex.: Consulta dentista"
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            required
          />
          <div className={styles.row2}>
            <Input
              id="cal-date"
              type="date"
              label="Data"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              required
            />
            <Input
              id="cal-time"
              type="time"
              label="Horário (opc.)"
              value={evTime}
              onChange={(e) => setEvTime(e.target.value)}
            />
          </div>
          <Select
            id="cal-category"
            label="Categoria"
            value={evCategory}
            onChange={(e) => setEvCategory(e.target.value as CalendarCategoryKey)}
          >
            {CALENDAR_CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </Select>
          <Textarea
            id="cal-notes"
            label="Observações (opc.)"
            value={evNotes}
            onChange={(e) => setEvNotes(e.target.value)}
          />
          {canShareHousehold ? (
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={evHousehold}
                onChange={(e) => setEvHousehold(e.target.checked)}
              />
              <span>Compartilhar com a casa</span>
            </label>
          ) : null}
          <Button type="submit" variant="primary" fullWidth disabled={saving}>
            {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar compromisso'}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
