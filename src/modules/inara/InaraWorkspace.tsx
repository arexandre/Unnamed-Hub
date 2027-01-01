'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pin,
  Plus,
  Repeat,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useSession } from '@/core/SessionProvider';
import {
  buildCalendarMonthCells,
  formatMonthLabelPt,
  shiftMonthYm,
} from '@/core/sprint3/calendar';
import {
  filterInaraTasks,
  getAreaLabel,
  getRecurrenceLabel,
  getShoppingCategoryLabel,
  INARA_AREAS,
  INARA_PRIORITIES,
  INARA_RECURRENCES,
  SHOPPING_CATEGORIES,
  type InaraAreaKey,
  type InaraTaskFilter,
  type InaraTaskPriority,
  type InaraTaskRecurrence,
  type InaraTaskStatus,
  type ShoppingCategoryKey,
} from '@/core/sprint3/inara';
import type {
  InaraNoteDto,
  InaraOverviewResponse,
  InaraShoppingItemDto,
  InaraTaskDto,
} from '@/core/sprint3/types';
import { formatShortDate } from '@/core/time';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Sheet } from '@/components/ui/Sheet';
import styles from './Inara.module.scss';

type InaraTab = 'tarefas' | 'calendario' | 'compras' | 'mural';

export interface InaraWorkspaceProps {
  apiBase: '/api/inara' | '/api/inara/morador';
  isResident?: boolean;
}

const WEEKDAY_HEADS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function InaraWorkspace({ apiBase, isResident = false }: InaraWorkspaceProps) {
  const { dataVersion, notifyDataChanged, refreshProgress, showUndoToast } = useSession();

  const [tab, setTab] = useState<InaraTab>('tarefas');
  const [data, setData] = useState<InaraOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Tasks state
  const [taskFilter, setTaskFilter] = useState<InaraTaskFilter>('all');
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tArea, setTArea] = useState<InaraAreaKey>('geral');
  const [tDue, setTDue] = useState('');
  const [tRecurrence, setTRecurrence] = useState<InaraTaskRecurrence>('none');
  const [tPriority, setTPriority] = useState<InaraTaskPriority>('normal');
  const [tAssignee, setTAssignee] = useState('');
  const [taskBusy, setTaskBusy] = useState(false);

  // Calendar tab state
  const [calMonth, setCalMonth] = useState('');
  const [selectedDay, setSelectedDay] = useState('');

  // Shopping state
  const [shopName, setShopName] = useState('');
  const [shopQty, setShopQty] = useState('');
  const [shopCat, setShopCat] = useState<ShoppingCategoryKey>('mercado');
  const [shopRecurring, setShopRecurring] = useState(false);
  const [shopFilterCat, setShopFilterCat] = useState<'all' | ShoppingCategoryKey>('all');
  const [shopBusy, setShopBusy] = useState(false);

  // Notes (Mural) state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [notePinned, setNotePinned] = useState(false);
  const [noteBusy, setNoteBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setError('');
      const res = await fetch(apiBase, { cache: 'no-store' });
      const json = (await res.json()) as InaraOverviewResponse & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Não foi possível carregar os dados da casa.');
        return;
      }
      setData(json);
      setCalMonth((prev) => prev || json.logicalToday.slice(0, 7));
      setSelectedDay((prev) => prev || json.logicalToday);
    } catch {
      setError('Sem conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, dataVersion]);

  const logicalToday = data?.logicalToday ?? '';
  const currentUserId = data?.currentUserId ?? '';

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return filterInaraTasks(data.tasks, taskFilter, currentUserId, logicalToday);
  }, [data, taskFilter, currentUserId, logicalToday]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, InaraTaskDto[]>();
    for (const task of data?.tasks ?? []) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate);
      if (list) list.push(task);
      else map.set(task.dueDate, [task]);
    }
    return map;
  }, [data?.tasks]);

  const monthCells = useMemo(() => {
    const ym = calMonth || logicalToday.slice(0, 7) || '2027-01';
    return buildCalendarMonthCells(ym);
  }, [calMonth, logicalToday]);

  const selectedDayTasks = useMemo(
    () => (selectedDay ? tasksByDate.get(selectedDay) ?? [] : []),
    [tasksByDate, selectedDay]
  );

  const filteredShopping = useMemo(() => {
    const list = data?.shoppingItems ?? [];
    if (shopFilterCat === 'all') return list;
    return list.filter((item) => item.category === shopFilterCat);
  }, [data?.shoppingItems, shopFilterCat]);

  const checkedShoppingCount = useMemo(
    () => (data?.shoppingItems ?? []).filter((i) => i.isChecked).length,
    [data?.shoppingItems]
  );

  function openNewTask(defaultDate?: string) {
    setEditingTaskId(null);
    setTTitle('');
    setTDesc('');
    setTArea('geral');
    setTDue(defaultDate ?? logicalToday);
    setTRecurrence('none');
    setTPriority('normal');
    setTAssignee('');
    setTaskSheetOpen(true);
  }

  function openEditTask(task: InaraTaskDto) {
    setEditingTaskId(task.id);
    setTTitle(task.title);
    setTDesc(task.description);
    setTArea(task.area);
    setTDue(task.dueDate ?? '');
    setTRecurrence(task.recurrence);
    setTPriority(task.priority);
    setTAssignee(task.assignedToUserId ?? '');
    setTaskSheetOpen(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!tTitle.trim() || taskBusy) return;
    setTaskBusy(true);
    setError('');
    try {
      const url = editingTaskId
        ? `${apiBase}/tasks/${encodeURIComponent(editingTaskId)}`
        : `${apiBase}/tasks`;
      const res = await fetch(url, {
        method: editingTaskId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tTitle.trim(),
          description: tDesc.trim(),
          area: tArea,
          dueDate: tDue || null,
          recurrence: tRecurrence,
          priority: tPriority,
          assignedToUserId: tAssignee || null,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao salvar tarefa.');
        return;
      }
      setTaskSheetOpen(false);
      await loadOverview();
      if (!isResident) {
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Sem conexão ao salvar tarefa.');
    } finally {
      setTaskBusy(false);
    }
  }

  async function handleTaskStatus(task: InaraTaskDto, nextStatus: InaraTaskStatus) {
    setError('');
    try {
      const res = await fetch(`${apiBase}/tasks/${encodeURIComponent(task.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        clientEventId?: string | null;
        eventId?: string | null;
        spawnedTask?: InaraTaskDto | null;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao atualizar tarefa.');
        return;
      }
      if (!isResident && nextStatus === 'done' && (json.clientEventId || json.eventId)) {
        showUndoToast({
          clientEventId: json.clientEventId ?? json.eventId!,
          label: json.spawnedTask
            ? `${task.title} (próxima criada)`
            : task.title,
          moduleId: 'inara',
          queued: false,
        });
      }
      await loadOverview();
      if (!isResident) {
        notifyDataChanged();
        void refreshProgress();
      }
    } catch {
      setError('Sem conexão ao atualizar tarefa.');
    }
  }

  async function handleDeleteTask(task: InaraTaskDto) {
    try {
      const res = await fetch(`${apiBase}/tasks/${encodeURIComponent(task.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await loadOverview();
        if (!isResident) {
          notifyDataChanged();
          void refreshProgress();
        }
      }
    } catch {
      setError('Erro ao remover tarefa.');
    }
  }

  async function handleAddShopping(e: React.FormEvent) {
    e.preventDefault();
    if (!shopName.trim() || shopBusy) return;
    setShopBusy(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/shopping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: shopName.trim(),
          category: shopCat,
          quantity: shopQty.trim(),
          isRecurring: shopRecurring,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao adicionar item.');
        return;
      }
      setShopName('');
      setShopQty('');
      setShopRecurring(false);
      await loadOverview();
    } catch {
      setError('Sem conexão ao adicionar item.');
    } finally {
      setShopBusy(false);
    }
  }

  async function handleToggleShopping(item: InaraShoppingItemDto) {
    try {
      const res = await fetch(`${apiBase}/shopping/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isChecked: !item.isChecked }),
      });
      if (res.ok) await loadOverview();
    } catch {
      setError('Erro ao atualizar item.');
    }
  }

  async function handleDeleteShopping(item: InaraShoppingItemDto) {
    try {
      const res = await fetch(`${apiBase}/shopping/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) await loadOverview();
    } catch {
      setError('Erro ao remover item.');
    }
  }

  async function handleClearCheckedShopping() {
    try {
      const res = await fetch(`${apiBase}/shopping/clear-checked`, { method: 'POST' });
      if (res.ok) await loadOverview();
    } catch {
      setError('Erro ao limpar comprados.');
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteBody.trim() || noteBusy) return;
    setNoteBusy(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: noteTitle.trim(),
          body: noteBody.trim(),
          pinned: notePinned,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error ?? 'Erro ao publicar recado.');
        return;
      }
      setNoteTitle('');
      setNoteBody('');
      setNotePinned(false);
      await loadOverview();
    } catch {
      setError('Sem conexão ao publicar recado.');
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleTogglePin(note: InaraNoteDto) {
    try {
      const res = await fetch(`${apiBase}/notes/${encodeURIComponent(note.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      if (res.ok) await loadOverview();
    } catch {
      setError('Erro ao fixar recado.');
    }
  }

  async function handleDeleteNote(note: InaraNoteDto) {
    try {
      const res = await fetch(`${apiBase}/notes/${encodeURIComponent(note.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) await loadOverview();
    } catch {
      setError('Erro ao remover recado.');
    }
  }

  function renderTaskRow(task: InaraTaskDto) {
    const isDone = task.status === 'done';
    const isOverdue = !isDone && task.dueDate !== null && task.dueDate < logicalToday;
    return (
      <div
        key={task.id}
        className={`${styles.taskRow} ${task.priority === 'high' && !isDone ? styles.taskHigh : ''}`}
      >
        <button
          type="button"
          className={styles.checkBtn}
          onClick={() => void handleTaskStatus(task, isDone ? 'todo' : 'done')}
          aria-pressed={isDone}
        >
          <span className={`${styles.checkbox} ${isDone ? styles.checkboxDone : ''}`}>
            {isDone ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
          </span>
          <span className={styles.copy}>
            <span className={`${styles.title} ${isDone ? styles.titleDone : ''}`}>
              {task.title}
            </span>
            <span className={styles.meta}>
              {getAreaLabel(task.area)}
              {task.assignedToName ? ` · ${task.assignedToName}` : ' · Qualquer'}
              {task.recurrence !== 'none' ? ` · ${getRecurrenceLabel(task.recurrence)}` : ''}
              {task.dueDate ? (
                <>
                  {' · '}
                  <span className={isOverdue ? styles.overdue : ''}>
                    {task.dueDate === logicalToday ? 'Hoje' : formatShortDate(task.dueDate)}
                    {isOverdue ? ' (atrasada)' : ''}
                  </span>
                </>
              ) : null}
            </span>
          </span>
        </button>

        <div className={styles.taskActions}>
          {!isDone ? (
            <button
              type="button"
              className={`${styles.statusPillBtn} ${
                task.status === 'doing' ? styles.statusPillDoing : ''
              }`}
              onClick={() =>
                void handleTaskStatus(task, task.status === 'doing' ? 'todo' : 'doing')
              }
            >
              {task.status === 'doing' ? 'Fazendo' : 'A fazer'}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.smallIconBtn}
            onClick={() => openEditTask(task)}
            aria-label={`Editar ${task.title}`}
          >
            Editar
          </button>
          <button
            type="button"
            className={styles.deleteBtn}
            onClick={() => void handleDeleteTask(task)}
            aria-label={`Remover ${task.title}`}
          >
            <Trash2 size={15} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.subTabs} role="tablist" aria-label="Áreas da Inara">
        {(
          [
            { id: 'tarefas', label: 'Tarefas' },
            { id: 'calendario', label: 'Calendário' },
            { id: 'compras', label: 'Compras' },
            { id: 'mural', label: 'Mural' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`${styles.subTabBtn} ${tab === item.id ? styles.subTabActive : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error ? <p className={styles.errorText}>{error}</p> : null}

      {loading && !data ? (
        <Card>
          <p className={styles.meta}>Carregando casa...</p>
        </Card>
      ) : tab === 'tarefas' ? (
        <div className={styles.sectionStack}>
          <div className={styles.toolbar}>
            <div className={styles.filterStrip} role="tablist" aria-label="Filtrar tarefas">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'mine', label: 'Minhas' },
                  { id: 'today', label: 'Hoje' },
                  { id: 'overdue', label: 'Atrasadas' },
                  { id: 'done', label: 'Concluídas' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={taskFilter === item.id}
                  className={`${styles.filterChip} ${
                    taskFilter === item.id ? styles.filterActive : ''
                  }`}
                  onClick={() => setTaskFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Button size="sm" variant="primary" onClick={() => openNewTask()}>
              <Plus size={15} strokeWidth={2} aria-hidden="true" />
              <span>Nova tarefa</span>
            </Button>
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              title="Nenhuma tarefa neste filtro"
              description="Crie uma tarefa doméstica única ou recorrente para a casa."
              action={
                <Button variant="primary" onClick={() => openNewTask()}>
                  Criar tarefa
                </Button>
              }
            />
          ) : (
            <div className={styles.list}>{filteredTasks.map(renderTaskRow)}</div>
          )}
        </div>
      ) : tab === 'calendario' ? (
        <div className={styles.calendarGridLayout}>
          <Card compact>
            <div className={styles.calHeader}>
              <button
                type="button"
                className={styles.calNavBtn}
                onClick={() => setCalMonth((m) => shiftMonthYm(m || logicalToday.slice(0, 7), -1))}
                aria-label="Mês anterior"
              >
                <ChevronLeft size={18} strokeWidth={1.75} />
              </button>
              <span className={styles.calMonthTitle}>
                {formatMonthLabelPt(calMonth || logicalToday.slice(0, 7))}
              </span>
              <button
                type="button"
                className={styles.calNavBtn}
                onClick={() => setCalMonth((m) => shiftMonthYm(m || logicalToday.slice(0, 7), 1))}
                aria-label="Próximo mês"
              >
                <ChevronRight size={18} strokeWidth={1.75} />
              </button>
            </div>

            <div className={styles.weekdaysRow}>
              {WEEKDAY_HEADS.map((w, i) => (
                <span key={i} className={styles.weekdayCell}>
                  {w}
                </span>
              ))}
            </div>

            <div className={styles.monthGrid}>
              {monthCells.map((cell) => {
                const dayTasks = tasksByDate.get(cell.date) ?? [];
                const hasOverdue = dayTasks.some(
                  (t) => t.status !== 'done' && cell.date < logicalToday
                );
                const hasPending = dayTasks.some((t) => t.status !== 'done');
                const hasDone = dayTasks.some((t) => t.status === 'done');
                const isSelected = cell.date === selectedDay;
                const isToday = cell.date === logicalToday;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    className={`${styles.dayCell} ${
                      !cell.inCurrentMonth ? styles.dayCellMuted : ''
                    } ${isSelected ? styles.dayCellSelected : ''} ${
                      isToday ? styles.dayCellToday : ''
                    }`}
                    onClick={() => setSelectedDay(cell.date)}
                  >
                    <span className={styles.dayNum}>{cell.day}</span>
                    <span className={styles.dotRow}>
                      {hasOverdue ? <span className={`${styles.dot} ${styles.dotRed}`} /> : null}
                      {hasPending && !hasOverdue ? (
                        <span className={`${styles.dot} ${styles.dotPrimary}`} />
                      ) : null}
                      {hasDone ? <span className={`${styles.dot} ${styles.dotGreen}`} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className={styles.sectionStack}>
            <SectionHeader
              title={
                selectedDay === logicalToday
                  ? 'Hoje'
                  : selectedDay
                  ? `Dia ${formatShortDate(selectedDay)}`
                  : 'Agenda'
              }
              action={
                <Button size="sm" variant="primary" onClick={() => openNewTask(selectedDay)}>
                  <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Nova tarefa</span>
                </Button>
              }
            />
            {selectedDayTasks.length === 0 ? (
              <EmptyState
                title="Sem tarefas neste dia"
                description="Toque em Nova tarefa para agendar algo para esta data."
              />
            ) : (
              <div className={styles.list}>{selectedDayTasks.map(renderTaskRow)}</div>
            )}
          </div>
        </div>
      ) : tab === 'compras' ? (
        <div className={styles.sectionStack}>
          <Card>
            <form onSubmit={(e) => void handleAddShopping(e)} className={styles.form}>
              <div className={styles.shopInputs}>
                <Input
                  id="shop-name"
                  label="Item"
                  placeholder="Ex.: Leite, detergente, ração..."
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  required
                />
                <Input
                  id="shop-qty"
                  label="Qtd. (opc.)"
                  placeholder="Ex.: 2 un."
                  value={shopQty}
                  onChange={(e) => setShopQty(e.target.value)}
                />
              </div>
              <div className={styles.shopBottom}>
                <Select
                  id="shop-cat"
                  label="Categoria"
                  value={shopCat}
                  onChange={(e) => setShopCat(e.target.value as ShoppingCategoryKey)}
                >
                  {SHOPPING_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </Select>
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={shopRecurring}
                    onChange={(e) => setShopRecurring(e.target.checked)}
                  />
                  <span>Item recorrente</span>
                </label>
              </div>
              <Button type="submit" variant="primary" fullWidth disabled={shopBusy}>
                <ShoppingCart size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{shopBusy ? 'Adicionando...' : 'Adicionar à lista'}</span>
              </Button>
            </form>
          </Card>

          <div className={styles.toolbar}>
            <div className={styles.filterStrip}>
              <button
                type="button"
                className={`${styles.filterChip} ${
                  shopFilterCat === 'all' ? styles.filterActive : ''
                }`}
                onClick={() => setShopFilterCat('all')}
              >
                Todas
              </button>
              {SHOPPING_CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`${styles.filterChip} ${
                    shopFilterCat === c.key ? styles.filterActive : ''
                  }`}
                  onClick={() => setShopFilterCat(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {checkedShoppingCount > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => void handleClearCheckedShopping()}>
                Limpar comprados ({checkedShoppingCount})
              </Button>
            ) : null}
          </div>

          {filteredShopping.length === 0 ? (
            <EmptyState
              title="Lista vazia"
              description="Adicione itens de mercado, limpeza, pets ou casa acima."
            />
          ) : (
            <div className={styles.list}>
              {filteredShopping.map((item) => (
                <div key={item.id} className={styles.taskRow}>
                  <button
                    type="button"
                    className={styles.checkBtn}
                    onClick={() => void handleToggleShopping(item)}
                    aria-pressed={item.isChecked}
                  >
                    <span
                      className={`${styles.checkbox} ${item.isChecked ? styles.checkboxDone : ''}`}
                    >
                      {item.isChecked ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
                    </span>
                    <span className={styles.copy}>
                      <span
                        className={`${styles.title} ${item.isChecked ? styles.titleDone : ''}`}
                      >
                        {item.name}
                        {item.quantity ? ` · ${item.quantity}` : ''}
                      </span>
                      <span className={styles.meta}>
                        {getShoppingCategoryLabel(item.category)}
                        {item.isRecurring ? (
                          <span className={styles.recurBadge}>
                            <Repeat size={11} strokeWidth={2} aria-hidden="true" />
                            Recorrente
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => void handleDeleteShopping(item)}
                    aria-label={`Remover ${item.name}`}
                  >
                    <Trash2 size={15} strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={styles.sectionStack}>
          <Card>
            <form onSubmit={(e) => void handleAddNote(e)} className={styles.form}>
              <Input
                id="note-title"
                label="Título (opcional)"
                placeholder="Ex.: Aviso sobre entrega"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
              />
              <Textarea
                id="note-body"
                label="Recado para a casa"
                placeholder="Escreva um aviso rápido para todos..."
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                required
              />
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={notePinned}
                  onChange={(e) => setNotePinned(e.target.checked)}
                />
                <span>Fixar no topo do mural</span>
              </label>
              <Button type="submit" variant="primary" fullWidth disabled={noteBusy}>
                {noteBusy ? 'Publicando...' : 'Publicar no mural'}
              </Button>
            </form>
          </Card>

          {(data?.notes ?? []).length === 0 ? (
            <EmptyState
              title="Mural vazio"
              description="Deixe recados, combinações ou avisos importantes da casa."
            />
          ) : (
            <div className={styles.notesGrid}>
              {(data?.notes ?? []).map((note) => (
                <Card key={note.id} className={note.pinned ? styles.notePinned : ''}>
                  <div className={styles.noteCardInner}>
                    <div className={styles.noteHeader}>
                      <div>
                        {note.title ? <h3 className={styles.noteTitle}>{note.title}</h3> : null}
                        <p className={styles.meta}>
                          {note.authorName} · {formatShortDate(note.createdAt.slice(0, 10))}
                        </p>
                      </div>
                      <div className={styles.noteActions}>
                        <button
                          type="button"
                          className={`${styles.pinBtn} ${note.pinned ? styles.pinBtnActive : ''}`}
                          onClick={() => void handleTogglePin(note)}
                          aria-label={note.pinned ? 'Desafixar recado' : 'Fixar recado'}
                        >
                          <Pin size={15} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => void handleDeleteNote(note)}
                          aria-label="Excluir recado"
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                    <p className={styles.noteBody}>{note.body}</p>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Sheet
        open={taskSheetOpen}
        onClose={() => setTaskSheetOpen(false)}
        title={editingTaskId ? 'Editar tarefa' : 'Nova tarefa da casa'}
      >
        <form onSubmit={(e) => void handleSaveTask(e)} className={styles.form}>
          <Input
            id="inara-task-title"
            label="Título"
            placeholder="Ex.: Levar o lixo para fora"
            value={tTitle}
            onChange={(e) => setTTitle(e.target.value)}
            required
          />
          <Textarea
            id="inara-task-desc"
            label="Detalhes (opcional)"
            value={tDesc}
            onChange={(e) => setTDesc(e.target.value)}
          />
          <div className={styles.row2}>
            <Select
              id="inara-task-area"
              label="Cômodo / Área"
              value={tArea}
              onChange={(e) => setTArea(e.target.value as InaraAreaKey)}
            >
              {INARA_AREAS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </Select>
            <Input
              id="inara-task-due"
              type="date"
              label="Data prevista"
              value={tDue}
              onChange={(e) => setTDue(e.target.value)}
            />
          </div>
          <div className={styles.row2}>
            <Select
              id="inara-task-recurrence"
              label="Recorrência"
              value={tRecurrence}
              onChange={(e) => setTRecurrence(e.target.value as InaraTaskRecurrence)}
            >
              {INARA_RECURRENCES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </Select>
            <Select
              id="inara-task-priority"
              label="Prioridade"
              value={tPriority}
              onChange={(e) => setTPriority(e.target.value as InaraTaskPriority)}
            >
              {INARA_PRIORITIES.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
          <Select
            id="inara-task-assignee"
            label="Responsável"
            value={tAssignee}
            onChange={(e) => setTAssignee(e.target.value)}
          >
            <option value="">Qualquer pessoa</option>
            {(data?.members ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="primary" fullWidth disabled={taskBusy}>
            {taskBusy ? 'Salvando...' : editingTaskId ? 'Salvar alterações' : 'Criar tarefa'}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
