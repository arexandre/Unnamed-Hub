'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Clock,
  CloudSun,
  Coins,
  Home,
  ListChecks,
  Newspaper,
  Pin,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import type { InaraAutoTaskRule } from '@/core/inara/autoTasks';
import type { HouseScoreResult } from '@/core/inara/houseScore';
import type { BoardStatus } from '@/core/inara/roundRobin';
import { formatCentsToBrl } from '@/core/inara/settlement';
import { InaraAutoTasksSection } from './InaraAutoTasksSection';
import { InaraChatPanel } from './InaraChatPanel';
import { InaraPantryPanel } from './InaraPantryPanel';
import { InaraRecipesPanel } from './InaraRecipesPanel';
import { InaraSettingsPanel } from './InaraSettingsPanel';
import styles from './InaraWorkspace.module.scss';

export type InaraTabKey =
  | 'overview'
  | 'tasks'
  | 'shopping'
  | 'finances'
  | 'journal'
  | 'chat'
  | 'pantry'
  | 'recipes'
  | 'settings'
  | 'horarios';

interface TaskItem {
  id: string;
  seqId: number;
  title: string;
  description: string;
  area: string;
  boardStatus: BoardStatus;
  priority: 'low' | 'normal' | 'high';
  weight: number;
  xpReward: number;
  dueDate: string | null;
  dueTime: string | null;
  emoji: string;
  version: number;
  assignedToUserId: string | null;
  assignedToName: string | null;
}

interface ShoppingItem {
  id: string;
  name: string;
  category: string;
  quantity: string;
  isChecked: boolean;
  isRecurring: boolean;
  urgency: 'Alta' | 'Normal' | 'Baixa';
  estimatedPriceCents: number;
  notes: string;
}

interface NoteItem {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

interface ExpenseItem {
  id: string;
  description: string;
  amountCents: number;
  expenseType: 'collective' | 'individual';
  paidByName: string;
  beneficiaryName: string | null;
  category: string;
  expenseDate: string;
  status: 'pending' | 'settled';
}

interface SettlementSummary {
  totalPendingCents: number;
  balances: Array<{
    userId: string;
    displayName: string;
    paidCents: number;
    shareCents: number;
    netCents: number;
  }>;
  transfers: Array<{
    fromUserId: string;
    fromName: string;
    toUserId: string;
    toName: string;
    amountCents: number;
  }>;
}

interface ResidentStat {
  userId: string;
  displayName: string;
  telegramLinked: boolean;
  telegramUsername: string;
}

interface AvailabilityItem {
  userId: string;
  displayName: string;
  status: 'available' | 'busy' | 'working' | 'sleeping' | 'away';
  label: string;
}

interface DailyJournalItem {
  id: string;
  journalDate: string;
  content: string;
  weatherSummary: string;
  createdAt: string;
}

interface HouseWeatherSnapshot {
  city: string;
  temperatureC: number;
  temperatureMinC?: number;
  temperatureMaxC?: number;
  precipitationProbabilityPct?: number;
  conditionLabel?: string;
  humidityPct: number;
}

interface HouseholdBillsPayload {
  recurring: Array<{
    id: string;
    title: string;
    category: string;
    amountCents: number;
    dueDay: number;
    splitCount: number;
  }>;
  pendingTransactions: Array<{
    id: string;
    title: string;
    category: string;
    amountCents: number;
    txDate: string;
    status: string;
  }>;
}

interface OverviewPayload {
  ok: boolean;
  currentUser: { id: string; displayName: string; role: string };
  tasks: TaskItem[];
  shopping: ShoppingItem[];
  notes: NoteItem[];
  expenses: ExpenseItem[];
  settlement: SettlementSummary;
  residentStats: ResidentStat[];
  dailyJournal: DailyJournalItem | null;
  dailyJournals?: DailyJournalItem[];
  houseScore?: HouseScoreResult;
  weatherCity?: string;
  weather?: HouseWeatherSnapshot | null;
  autoTaskRules?: InaraAutoTaskRule[];
  householdBills?: HouseholdBillsPayload;
  householdAvailability: AvailabilityItem[];
}

interface ResidentScheduleItem {
  id?: string;
  blockType: 'sleep' | 'work' | 'study' | 'busy';
  label: string;
  startHhmm: string;
  endHhmm: string;
  daysOfWeek: number[];
}

const KANBAN_COLUMNS: Array<{ key: BoardStatus; label: string }> = [
  { key: 'backlog', label: 'Planejadas' },
  { key: 'todo', label: 'A Fazer' },
  { key: 'in_progress', label: 'Em Andamento' },
  { key: 'done', label: 'Concluídas' },
];

const SHOPPING_CAT_LABELS: Record<string, string> = {
  mercado: 'Mercado',
  limpeza: 'Limpeza',
  hortifruti: 'Hortifruti',
  pets: 'Pets',
  farmacia: 'Farmácia',
  casa: 'Casa',
};

const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function InaraWorkspace({
  initialTab = 'overview',
  isResident = false,
}: {
  initialTab?: InaraTabKey;
  basePath?: string;
  isResident?: boolean;
}) {
  const [tab, setTab] = useState<InaraTabKey>(initialTab);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  // Tasks form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskWeight, setTaskWeight] = useState(2);
  const [taskDue, setTaskDue] = useState('');
  const [taskAssignFair, setTaskAssignFair] = useState(true);
  const [showAutoTasks, setShowAutoTasks] = useState(false);

  // Quick 1-line Shopping state
  const [shopQuickLine, setShopQuickLine] = useState('');
  const [shopSubmitting, setShopSubmitting] = useState(false);
  const [shopSuggestions, setShopSuggestions] = useState<
    Array<{
      id: string;
      name: string;
      shoppingCategory: string;
      defaultUnit: string;
    }>
  >([]);
  const [editingShopId, setEditingShopId] = useState<string | null>(null);
  const [editShopQty, setEditShopQty] = useState('');
  const [editShopCat, setEditShopCat] = useState('mercado');
  const [editShopUrgency, setEditShopUrgency] = useState<'Alta' | 'Normal' | 'Baixa'>('Normal');
  const [editShopPrice, setEditShopPrice] = useState('');

  // Checkout shopping -> Finanças da Casa
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutAmount, setCheckoutAmount] = useState('');
  const [checkoutDesc, setCheckoutDesc] = useState('Compras de mercado');
  const [checkoutMirror, setCheckoutMirror] = useState(true);
  const [checkoutClear, setCheckoutClear] = useState(true);

  // Household Finances state
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expType, setExpType] = useState<'collective' | 'individual'>('collective');
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expBeneficiary, setExpBeneficiary] = useState('');
  const [expCategory, setExpCategory] = useState('casa');
  const [expMirrorFinance, setExpMirrorFinance] = useState(false);

  // Unified Journal state
  const [journalFilter, setJournalFilter] = useState<'all' | 'reports' | 'notices'>('all');
  const [generatingJournal, setGeneratingJournal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  // Resident availability ("Meus Horários")
  const [resSchedules, setResSchedules] = useState<ResidentScheduleItem[]>([]);
  const [schedType, setSchedType] = useState<'sleep' | 'work' | 'study' | 'busy'>('work');
  const [schedLabel, setSchedLabel] = useState('');
  const [schedStart, setSchedStart] = useState('09:00');
  const [schedEnd, setSchedEnd] = useState('18:00');
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [availBusy, setAvailBusy] = useState(false);

  const apiRoot = isResident ? '/api/inara/morador' : '/api/inara';

  const notify = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setFeedback({ msg, tone });
    window.setTimeout(() => setFeedback(null), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiRoot}/v2`, { cache: 'no-store' });
      const json = (await res.json()) as OverviewPayload;
      if (res.ok && json.ok) {
        setData(json);
        if (!expPaidBy && json.currentUser?.id) {
          setExpPaidBy(json.currentUser.id);
        }
      } else {
        notify('Não foi possível carregar os dados da casa.', 'err');
      }
    } catch {
      notify('Erro de conexão ao carregar Inara.', 'err');
    } finally {
      setLoading(false);
    }
  }, [apiRoot, notify, expPaidBy]);

  const loadResidentAvailability = useCallback(async () => {
    if (!isResident) return;
    try {
      const res = await fetch('/api/inara/morador/availability', { cache: 'no-store' });
      const json = (await res.json()) as {
        ok?: boolean;
        schedules?: ResidentScheduleItem[];
      };
      if (res.ok && json.ok) {
        setResSchedules(json.schedules ?? []);
      }
    } catch {
      // ignore
    }
  }, [isResident]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (isResident && tab === 'horarios') {
      void loadResidentAvailability();
    }
  }, [isResident, tab, loadResidentAvailability]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const res = await fetch(`${apiRoot}/tasks-v2`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: taskTitle.trim(),
        weight: taskWeight,
        dueDate: taskDue || null,
        autoAssignFair: taskAssignFair,
      }),
    });
    if (res.ok) {
      setTaskTitle('');
      setTaskDue('');
      notify('Tarefa criada!');
      void loadAll();
    } else {
      notify('Erro ao criar tarefa.', 'err');
    }
  }

  async function handleTaskPatch(
    task: TaskItem,
    patch: Record<string, unknown>,
    successMsg?: string
  ) {
    const res = await fetch(`${apiRoot}/tasks-v2/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...patch, expectedVersion: task.version }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok) {
      notify(json.error || 'Erro ao atualizar tarefa.', 'err');
      return;
    }
    if (successMsg) notify(successMsg);
    void loadAll();
  }

  async function handleBatchComplete() {
    if (!data || selectedTaskIds.length === 0) return;
    for (const id of selectedTaskIds) {
      const task = data.tasks.find((t) => t.id === id);
      if (task && task.boardStatus !== 'done') {
        await fetch(`${apiRoot}/tasks-v2/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ boardStatus: 'done', expectedVersion: task.version }),
        });
      }
    }
    setSelectedTaskIds([]);
    notify('Tarefas selecionadas concluídas!');
    void loadAll();
  }

  async function handleQuickAddShopping(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = shopQuickLine.trim();
    if (!trimmed || shopSubmitting) return;
    setShopSubmitting(true);
    try {
      const res = await fetch(`${apiRoot}/shopping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quickLine: trimmed }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        addedCount?: number;
        error?: string;
      };
      if (res.ok && json.ok) {
        setShopQuickLine('');
        setShopSuggestions([]);
        notify(
          json.addedCount && json.addedCount > 1
            ? `${json.addedCount} itens adicionados à lista!`
            : 'Item adicionado à lista!'
        );
        void loadAll();
      } else {
        notify(json.error || 'Erro ao adicionar item.', 'err');
      }
    } finally {
      setShopSubmitting(false);
    }
  }

  async function handleQuickPickSuggestion(s: {
    name: string;
    shoppingCategory: string;
    defaultUnit: string;
  }) {
    setShopSubmitting(true);
    try {
      const res = await fetch(`${apiRoot}/shopping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: s.name,
          category: s.shoppingCategory,
          quantity: '',
        }),
      });
      if (res.ok) {
        setShopQuickLine('');
        setShopSuggestions([]);
        notify(`${s.name} adicionado!`);
        void loadAll();
      }
    } finally {
      setShopSubmitting(false);
    }
  }

  async function handleToggleShopping(item: ShoppingItem) {
    await fetch(`${apiRoot}/shopping/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isChecked: !item.isChecked }),
    });
    void loadAll();
  }

  function startEditShoppingItem(item: ShoppingItem) {
    if (editingShopId === item.id) {
      setEditingShopId(null);
      return;
    }
    setEditingShopId(item.id);
    setEditShopQty(item.quantity || '');
    setEditShopCat(item.category || 'mercado');
    setEditShopUrgency(item.urgency || 'Normal');
    setEditShopPrice(
      item.estimatedPriceCents > 0 ? (item.estimatedPriceCents / 100).toFixed(2).replace('.', ',') : ''
    );
  }

  async function handleSaveShoppingDetails(item: ShoppingItem) {
    await fetch(`${apiRoot}/shopping/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: editShopCat,
        quantity: editShopQty.trim(),
      }),
    });
    if (!isResident) {
      const parsedPrice = Math.round(
        Number(editShopPrice.replace(/[^\d,.-]/g, '').replace(',', '.')) * 100
      );
      await fetch('/api/inara/shopping/meta', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId: item.id,
          urgency: editShopUrgency,
          estimatedPriceCents: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
        }),
      });
    }
    setEditingShopId(null);
    notify('Detalhes do item salvos.');
    void loadAll();
  }

  async function handleClearCheckedShopping() {
    await fetch(`${apiRoot}/shopping/clear-checked`, { method: 'POST' }).catch(() =>
      fetch(`${apiRoot}/shopping`, { method: 'DELETE' })
    );
    notify('Itens marcados limpos.');
    void loadAll();
  }

  async function handleCheckoutShoppingToFinances(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutAmount.trim()) return;
    const res = await fetch('/api/inara/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: checkoutDesc.trim() || 'Compras de mercado',
        amountText: checkoutAmount.trim(),
        expenseType: 'collective',
        category: 'mercado',
        mirrorToFinance: checkoutMirror,
      }),
    });
    if (res.ok) {
      if (checkoutClear) {
        await fetch(`${apiRoot}/shopping/clear-checked`, { method: 'POST' }).catch(() => null);
      }
      setCheckoutOpen(false);
      setCheckoutAmount('');
      notify('Compra lançada em Finanças da Casa!');
      void loadAll();
    } else {
      notify('Informe um valor válido para lançar a compra.', 'err');
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expDesc.trim() || !expAmount.trim()) return;
    const res = await fetch('/api/inara/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: expDesc.trim(),
        amountText: expAmount.trim(),
        expenseType: expType,
        paidByUserId: expPaidBy || data?.currentUser.id,
        beneficiaryUserId: expType === 'individual' ? expBeneficiary || null : null,
        category: expCategory,
        mirrorToFinance: expMirrorFinance,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      linkedFinanceTxId?: string | null;
      error?: string;
    };
    if (res.ok && json.ok) {
      setExpDesc('');
      setExpAmount('');
      notify(
        json.linkedFinanceTxId
          ? 'Despesa lançada na casa e espelhada no seu Finanças!'
          : 'Despesa lançada em Finanças da Casa!'
      );
      void loadAll();
    } else {
      notify(json.error || 'Erro ao lançar despesa.', 'err');
    }
  }

  async function handleSettleExpenses() {
    const res = await fetch('/api/inara/expenses/settle', { method: 'POST' });
    if (res.ok) {
      notify('Despesas pendentes quitadas!');
      void loadAll();
    } else {
      notify('Erro ao quitar despesas.', 'err');
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    const res = await fetch(`${apiRoot}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: noteTitle.trim(), body: noteBody.trim(), pinned: true }),
    });
    if (res.ok) {
      setNoteTitle('');
      setNoteBody('');
      notify('Aviso publicado no Jornal da Casa!');
      void loadAll();
    }
  }

  async function handleGenerateTodayJournal() {
    setGeneratingJournal(true);
    try {
      const res = await fetch('/api/inara/routines/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routineKey: 'bom_dia' }),
      });
      const json = (await res.json().catch(() => ({}))) as { summary?: string };
      notify(json.summary || 'Edição de hoje do Jornal da Casa gerada!');
      void loadAll();
    } finally {
      setGeneratingJournal(false);
    }
  }

  async function handleAddResidentSchedule(e: React.FormEvent) {
    e.preventDefault();
    setAvailBusy(true);
    try {
      const next: ResidentScheduleItem[] = [
        ...resSchedules,
        {
          blockType: schedType,
          label: schedLabel.trim() || (schedType === 'work' ? 'Trabalho' : schedType === 'sleep' ? 'Sono' : 'Compromisso'),
          startHhmm: schedStart,
          endHhmm: schedEnd,
          daysOfWeek: schedDays,
        },
      ];
      const res = await fetch('/api/inara/morador/availability', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedules: next }),
      });
      if (res.ok) {
        setSchedLabel('');
        notify('Horário salvo!');
        await loadResidentAvailability();
        void loadAll();
      }
    } finally {
      setAvailBusy(false);
    }
  }

  const openTasksCount = data?.tasks.filter((t) => t.boardStatus !== 'done').length ?? 0;
  const pendingShoppingCount = data?.shopping.filter((s) => !s.isChecked).length ?? 0;
  const checkedShoppingItems = useMemo(
    () => (data?.shopping ?? []).filter((s) => s.isChecked),
    [data?.shopping]
  );
  const checkedEstimatedCents = useMemo(
    () => checkedShoppingItems.reduce((acc, s) => acc + (s.estimatedPriceCents || 0), 0),
    [checkedShoppingItems]
  );
  const myBalance = data?.settlement.balances.find((b) => b.userId === data.currentUser.id);

  // Unified editorial timeline for Jornal da Casa
  const journalTimeline = useMemo(() => {
    const items: Array<
      | { kind: 'report'; id: string; sortKey: string; dateLabel: string; weatherSummary: string; content: string }
      | { kind: 'notice'; id: string; sortKey: string; title: string; body: string; authorName: string; pinned: boolean }
    > = [];

    if (journalFilter === 'all' || journalFilter === 'reports') {
      const journals = data?.dailyJournals ?? (data?.dailyJournal ? [data.dailyJournal] : []);
      for (const j of journals) {
        items.push({
          kind: 'report',
          id: j.id,
          sortKey: j.createdAt || `${j.journalDate}T08:30:00Z`,
          dateLabel: j.journalDate,
          weatherSummary: j.weatherSummary,
          content: j.content,
        });
      }
    }

    if (journalFilter === 'all' || journalFilter === 'notices') {
      for (const n of data?.notes ?? []) {
        items.push({
          kind: 'notice',
          id: n.id,
          sortKey: n.updatedAt || n.createdAt,
          title: n.title || 'Aviso da Casa',
          body: n.body,
          authorName: n.authorName,
          pinned: n.pinned,
        });
      }
    }

    return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [data?.dailyJournals, data?.dailyJournal, data?.notes, journalFilter]);

  const scoreBandClass =
    data?.houseScore?.band === 'impecavel' || data?.houseScore?.band === 'em_ordem'
      ? styles.houseScoreBandGood
      : data?.houseScore?.band === 'atencao'
        ? styles.houseScoreBandWarn
        : styles.houseScoreBandLow;

  return (
    <div className={`${styles.page} ${isResident ? styles.residentPage : ''}`}>
      <div className={styles.headerRow}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>
            {isResident ? 'Inara · Portal do Morador' : 'Inara · Gestão da Casa'}
          </h1>
          <p className={styles.subtitle}>
            Pontuação da casa, rotinas com clima, compras rápidas, jornal e finanças
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void loadAll()}>
          <RefreshCw size={14} aria-hidden="true" />
          <span>Atualizar</span>
        </Button>
      </div>

      {isResident && (
        <div className={styles.tabBar}>
          {(
            [
              ['overview', 'Início'],
              ['tasks', 'Tarefas'],
              ['shopping', 'Compras'],
              ['journal', 'Jornal'],
              ['horarios', 'Meus Horários'],
              ['settings', 'Telegram'],
            ] as Array<[InaraTabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`${styles.tabBtn} ${tab === key ? styles.tabBtnActive : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {feedback && (
        <div className={feedback.tone === 'ok' ? styles.bannerOk : styles.bannerErr}>
          {feedback.msg}
        </div>
      )}

      {loading && !data ? (
        <HubLoadingScreen variant="fullscreen" onRetry={() => void loadAll()} />
      ) : null}

      {data && tab === 'overview' && (
        <>
          {data.houseScore && (
            <section className={styles.sectionCard}>
              <div className={styles.houseScoreHero}>
                <div>
                  <span className={styles.statLabel}>Pontuação da Casa</span>
                  <div className={styles.houseScoreNumber}>{data.houseScore.score}%</div>
                </div>
                <span className={`${styles.houseScoreBand} ${scoreBandClass}`}>
                  {data.houseScore.bandLabel}
                </span>
              </div>
              <div className={styles.scoreSubGrid}>
                {data.houseScore.subcategories.map((sub) => (
                  <div key={sub.key} className={styles.scoreSubItem}>
                    <div className={styles.scoreSubHead}>
                      <span>{sub.label}</span>
                      <span>{sub.score}%</span>
                    </div>
                    <div className={styles.scoreBarTrack}>
                      <div
                        className={styles.scoreBarFill}
                        style={{ width: `${sub.score}%` }}
                      />
                    </div>
                    <span className={styles.statHint}>{sub.reason}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {data.weather && (
            <div className={styles.weatherCompact}>
              <div className={styles.inlineActions}>
                <CloudSun size={20} aria-hidden="true" />
                <div>
                  <strong>{data.weather.city}</strong> ·{' '}
                  <span>{data.weather.conditionLabel ?? 'Tempo estável'}</span>
                  <div className={styles.statHint}>
                    Mín {data.weather.temperatureMinC ?? data.weather.temperatureC}° / Máx{' '}
                    {data.weather.temperatureMaxC ?? data.weather.temperatureC}° · Chance de chuva{' '}
                    <strong>{data.weather.precipitationProbabilityPct ?? 0}%</strong>
                  </div>
                </div>
              </div>
              <span className={styles.weatherTemp}>{data.weather.temperatureC}°C</span>
            </div>
          )}

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <Home size={16} aria-hidden="true" /> Quem está disponível agora
              </span>
            </h2>
            <div className={styles.availabilityGrid}>
              {data.householdAvailability.map((a) => (
                <div key={a.userId} className={styles.availChip}>
                  <span
                    className={
                      a.status === 'available'
                        ? styles.availDotOk
                        : a.status === 'busy' || a.status === 'working'
                          ? styles.availDotBusy
                          : styles.availDotOff
                    }
                  />
                  <strong>{a.displayName}</strong>
                  <span>· {a.label}</span>
                </div>
              ))}
            </div>
          </section>

          <div className={styles.summaryGrid}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Tarefas abertas</span>
              <span className={styles.statValue}>{openTasksCount}</span>
              <span className={styles.statHint}>Com divisão justa entre os moradores</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Lista de compras</span>
              <span className={styles.statValue}>{pendingShoppingCount}</span>
              <span className={styles.statHint}>itens pendentes no mercado</span>
            </div>
            {!isResident && (
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Seu saldo em Finanças</span>
                <span className={styles.statValue}>
                  {myBalance ? formatCentsToBrl(myBalance.netCents) : 'R$ 0,00'}
                </span>
                <span className={styles.statHint}>
                  Pendente na casa: {formatCentsToBrl(data.settlement.totalPendingCents)}
                </span>
              </div>
            )}
          </div>

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <Newspaper size={16} aria-hidden="true" /> Jornal da Casa
              </span>
              {!isResident ? (
                <Link href="/inara/jornal" className={styles.inlineLink}>
                  Ver tudo →
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.miniBtn}
                  onClick={() => setTab('journal')}
                >
                  Abrir Jornal
                </button>
              )}
            </h2>
            <div className={styles.journalBox}>
              {data.dailyJournal
                ? data.dailyJournal.content
                : 'Nenhuma edição gerada hoje ainda. Abra o Jornal da Casa para gerar a edição de hoje.'}
            </div>
            {data.notes.length > 0 && (
              <div className={styles.stackList}>
                {data.notes.slice(0, 3).map((n) => (
                  <div key={n.id} className={styles.listItem}>
                    <div>
                      <strong>{n.title || 'Aviso'}</strong>
                      <div className={styles.subtitle}>{n.body}</div>
                    </div>
                    <span className={styles.statHint}>{n.authorName}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {data && tab === 'tasks' && (
        <>
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <ListChecks size={16} aria-hidden="true" /> Nova Tarefa da Casa
              </span>
              <div className={styles.inlineActions}>
                {!isResident && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowAutoTasks((v) => !v)}
                  >
                    {showAutoTasks ? 'Ocultar Automáticas' : 'Rotinas & Tarefas Automáticas'}
                  </Button>
                )}
                {selectedTaskIds.length > 0 && (
                  <Button size="sm" onClick={() => void handleBatchComplete()}>
                    Concluir {selectedTaskIds.length} selecionada(s)
                  </Button>
                )}
              </div>
            </h2>
            <form className={styles.formRow} onSubmit={(e) => void handleCreateTask(e)}>
              <div className={styles.field}>
                <label className={styles.fieldLabel}>Título</label>
                <input
                  className={styles.input}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ex.: Lavar a louça do jantar"
                  required
                />
              </div>
              <div className={styles.field} style={{ maxWidth: 120 }}>
                <label className={styles.fieldLabel}>Esforço</label>
                <select
                  className={styles.select}
                  value={taskWeight}
                  onChange={(e) => setTaskWeight(Number(e.target.value))}
                >
                  <option value={1}>Leve (1)</option>
                  <option value={2}>Normal (2)</option>
                  <option value={3}>Médio (3)</option>
                  <option value={4}>Pesado (4)</option>
                  <option value={5}>Intenso (5)</option>
                </select>
              </div>
              <div className={styles.field} style={{ maxWidth: 150 }}>
                <label className={styles.fieldLabel}>Prazo</label>
                <input
                  className={styles.input}
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                />
              </div>
              <label className={styles.checkLabel}>
                <input
                  type="checkbox"
                  checked={taskAssignFair}
                  onChange={(e) => setTaskAssignFair(e.target.checked)}
                />
                Divisão justa automática
              </label>
              <Button type="submit" size="sm">
                Adicionar
              </Button>
            </form>
          </section>

          {!isResident && showAutoTasks && (
            <InaraAutoTasksSection
              rules={data.autoTaskRules ?? []}
              rainProbabilityPct={data.weather?.precipitationProbabilityPct ?? 0}
              weatherCity={data.weatherCity ?? 'Araguari'}
              onChanged={() => void loadAll()}
              onNotify={notify}
            />
          )}

          <div className={styles.kanbanGrid}>
            {KANBAN_COLUMNS.map((col) => {
              const colTasks = data.tasks.filter((t) => t.boardStatus === col.key);
              return (
                <div key={col.key} className={styles.kanbanCol}>
                  <div className={styles.kanbanColHead}>
                    <span>{col.label}</span>
                    <span>{colTasks.length}</span>
                  </div>
                  {colTasks.map((t) => (
                    <div key={t.id} className={styles.taskCard}>
                      <div className={styles.taskTop}>
                        <label className={styles.checkLabel}>
                          <input
                            type="checkbox"
                            checked={selectedTaskIds.includes(t.id)}
                            onChange={(e) =>
                              setSelectedTaskIds((prev) =>
                                e.target.checked
                                  ? [...prev, t.id]
                                  : prev.filter((x) => x !== t.id)
                              )
                            }
                          />
                          <span className={styles.seqBadge}>
                            #{String(t.seqId).padStart(4, '0')}
                          </span>
                        </label>
                        {t.dueDate && <span className={styles.statHint}>📅 {t.dueDate}</span>}
                      </div>
                      <div className={styles.taskTitle}>{t.title}</div>
                      {t.description && !t.description.startsWith('Tarefa automática') ? (
                        <div className={styles.statHint}>
                          {t.description.replace(/\[auto:[^\]]+\]/g, '').trim()}
                        </div>
                      ) : null}
                      <div className={styles.taskMeta}>
                        <span>👤 {t.assignedToName || 'Sem responsável'}</span>
                      </div>
                      <div className={styles.taskActions}>
                        {t.boardStatus !== 'done' ? (
                          <button
                            type="button"
                            className={`${styles.miniBtn} ${styles.miniBtnPrimary}`}
                            onClick={() =>
                              void handleTaskPatch(
                                t,
                                { boardStatus: 'done' },
                                `Tarefa #${String(t.seqId).padStart(4, '0')} concluída!`
                              )
                            }
                          >
                            Concluir
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() =>
                              void handleTaskPatch(t, { boardStatus: 'todo' }, 'Tarefa reaberta.')
                            }
                          >
                            Reabrir
                          </button>
                        )}
                        {t.boardStatus !== 'in_progress' && t.boardStatus !== 'done' && (
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() =>
                              void handleTaskPatch(t, { boardStatus: 'in_progress' })
                            }
                          >
                            Iniciar
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() =>
                            void handleTaskPatch(
                              t,
                              { reassignFair: true },
                              'Responsável redistribuído!'
                            )
                          }
                        >
                          Redistribuir
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() =>
                            void handleTaskPatch(t, { isArchived: true }, 'Tarefa arquivada.')
                          }
                        >
                          Arquivar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}

      {data && tab === 'shopping' && (
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            <span>
              <ShoppingCart size={16} aria-hidden="true" /> Lista de Compras
            </span>
            <div className={styles.inlineActions}>
              {checkedShoppingItems.length > 0 && !isResident && (
                <Button
                  size="sm"
                  onClick={() => {
                    if (checkedEstimatedCents > 0 && !checkoutAmount) {
                      setCheckoutAmount(
                        (checkedEstimatedCents / 100).toFixed(2).replace('.', ',')
                      );
                    }
                    setCheckoutOpen((v) => !v);
                  }}
                >
                  Finalizar compra / Lançar em Finanças ({checkedShoppingItems.length})
                </Button>
              )}
              {checkedShoppingItems.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void handleClearCheckedShopping()}
                >
                  Limpar marcados
                </Button>
              )}
            </div>
          </h2>

          <form className={styles.quickShopBar} onSubmit={(e) => void handleQuickAddShopping(e)}>
            <input
              className={styles.quickShopInput}
              value={shopQuickLine}
              onChange={(e) => {
                const val = e.target.value;
                setShopQuickLine(val);
                if (!val.trim() || val.includes(',')) {
                  setShopSuggestions([]);
                  return;
                }
                const endpoint = isResident
                  ? `/api/inara/morador/catalog/shopping?q=${encodeURIComponent(val.trim())}`
                  : `/api/catalogs/shopping?q=${encodeURIComponent(val.trim())}`;
                void fetch(endpoint)
                  .then((r) => r.json())
                  .then((j: { ok?: boolean; items?: typeof shopSuggestions }) => {
                    if (j.ok && Array.isArray(j.items)) {
                      setShopSuggestions(j.items.slice(0, 6));
                    }
                  })
                  .catch(() => {});
              }}
              placeholder="Adicionar item... (dica: separe por vírgula, ex.: leite, ovos, café)"
              disabled={shopSubmitting}
            />
            <Button type="submit" size="sm" disabled={shopSubmitting || !shopQuickLine.trim()}>
              <Plus size={16} aria-hidden="true" />
            </Button>
          </form>

          {shopSuggestions.length > 0 && (
            <div className={styles.chipRow}>
              {shopSuggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={styles.miniBtn}
                  onClick={() => void handleQuickPickSuggestion(s)}
                >
                  + {s.name} ({SHOPPING_CAT_LABELS[s.shoppingCategory] ?? s.shoppingCategory})
                </button>
              ))}
            </div>
          )}

          {checkoutOpen && !isResident && (
            <form
              className={styles.checkoutBox}
              onSubmit={(e) => void handleCheckoutShoppingToFinances(e)}
            >
              <strong>Lançar compra em Finanças da Casa</strong>
              <div className={styles.formRow}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel}>Descrição</label>
                  <input
                    className={styles.input}
                    value={checkoutDesc}
                    onChange={(e) => setCheckoutDesc(e.target.value)}
                    required
                  />
                </div>
                <div className={styles.field} style={{ maxWidth: 150 }}>
                  <label className={styles.fieldLabel}>Total pago (R$)</label>
                  <input
                    className={styles.input}
                    value={checkoutAmount}
                    onChange={(e) => setCheckoutAmount(e.target.value)}
                    placeholder="145,80"
                    required
                  />
                </div>
                <Button type="submit" size="sm">
                  <Check size={14} aria-hidden="true" /> Confirmar lançamento
                </Button>
              </div>
              <div className={styles.inlineActions}>
                <label className={styles.checkLabel}>
                  <input
                    type="checkbox"
                    checked={checkoutMirror}
                    onChange={(e) => setCheckoutMirror(e.target.checked)}
                  />
                  Espelhar minha cota no meu Finanças pessoal
                </label>
                <label className={styles.checkLabel}>
                  <input
                    type="checkbox"
                    checked={checkoutClear}
                    onChange={(e) => setCheckoutClear(e.target.checked)}
                  />
                  Limpar itens marcados após lançar
                </label>
              </div>
            </form>
          )}

          {data.shopping.length === 0 ? (
            <p className={styles.subtitle}>
              Lista vazia. Digite acima e aperte Enter para adicionar rapidamente.
            </p>
          ) : (
            <div className={styles.stackList}>
              {data.shopping.map((item) => (
                <div key={item.id} className={styles.listItemCol}>
                  <div className={styles.listItemRow}>
                    <label className={styles.checkLabel}>
                      <input
                        type="checkbox"
                        checked={item.isChecked}
                        onChange={() => void handleToggleShopping(item)}
                      />
                      <span
                        style={{
                          textDecoration: item.isChecked ? 'line-through' : 'none',
                          opacity: item.isChecked ? 0.6 : 1,
                        }}
                      >
                        <strong>{item.name}</strong>
                        {item.quantity ? ` (${item.quantity})` : ''} ·{' '}
                        {SHOPPING_CAT_LABELS[item.category] ?? item.category}
                      </span>
                    </label>
                    <div className={styles.inlineActions}>
                      {item.urgency !== 'Normal' && (
                        <span
                          className={
                            item.urgency === 'Alta' ? styles.urgencyAlta : styles.urgencyBaixa
                          }
                        >
                          {item.urgency}
                        </span>
                      )}
                      <button
                        type="button"
                        className={styles.miniBtn}
                        onClick={() => startEditShoppingItem(item)}
                      >
                        {editingShopId === item.id ? 'Fechar' : 'Detalhes'}
                      </button>
                    </div>
                  </div>

                  {editingShopId === item.id && (
                    <div className={styles.quickShopEditBox}>
                      <input
                        className={styles.input}
                        style={{ maxWidth: 110 }}
                        value={editShopQty}
                        onChange={(e) => setEditShopQty(e.target.value)}
                        placeholder="Qtd. (ex: 2 un)"
                      />
                      <select
                        className={styles.select}
                        style={{ maxWidth: 130 }}
                        value={editShopCat}
                        onChange={(e) => setEditShopCat(e.target.value)}
                      >
                        {Object.entries(SHOPPING_CAT_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      {!isResident && (
                        <>
                          <select
                            className={styles.select}
                            style={{ maxWidth: 110 }}
                            value={editShopUrgency}
                            onChange={(e) =>
                              setEditShopUrgency(e.target.value as 'Alta' | 'Normal' | 'Baixa')
                            }
                          >
                            <option value="Alta">Alta</option>
                            <option value="Normal">Normal</option>
                            <option value="Baixa">Baixa</option>
                          </select>
                          <input
                            className={styles.input}
                            style={{ maxWidth: 115 }}
                            value={editShopPrice}
                            onChange={(e) => setEditShopPrice(e.target.value)}
                            placeholder="Preço R$"
                          />
                        </>
                      )}
                      <Button
                        size="sm"
                        onClick={() => void handleSaveShoppingDetails(item)}
                      >
                        Salvar
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {data && tab === 'finances' && !isResident && (
        <>
          <div className={styles.twoCol}>
            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>
                <span>
                  <Coins size={16} aria-hidden="true" /> Quem paga o quê
                </span>
                {data.settlement.totalPendingCents > 0 && (
                  <Button size="sm" onClick={() => void handleSettleExpenses()}>
                    Fechar mês / Quitar
                  </Button>
                )}
              </h2>
              {data.settlement.transfers.length === 0 ? (
                <p className={styles.subtitle}>Tudo quitado entre os moradores!</p>
              ) : (
                data.settlement.transfers.map((tr, i) => (
                  <div key={i} className={styles.transferRow}>
                    <span>
                      {tr.fromName} ➡️ {tr.toName}
                    </span>
                    <strong>{formatCentsToBrl(tr.amountCents)}</strong>
                  </div>
                ))
              )}
              <div className={styles.stackList}>
                {data.settlement.balances.map((b) => (
                  <div key={b.userId} className={styles.leaderboardRow}>
                    <span>{b.displayName}</span>
                    <span>
                      Pagou {formatCentsToBrl(b.paidCents)} · Saldo{' '}
                      <strong>{formatCentsToBrl(b.netCents)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>Lançar despesa da casa</h2>
              <form className={styles.stackList} onSubmit={(e) => void handleAddExpense(e)}>
                <div className={styles.formRow}>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Descrição</label>
                    <input
                      className={styles.input}
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      placeholder="Ex.: Mercado da semana"
                      required
                    />
                  </div>
                  <div className={styles.field} style={{ maxWidth: 130 }}>
                    <label className={styles.fieldLabel}>Valor (R$)</label>
                    <input
                      className={styles.input}
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      placeholder="125,90"
                      required
                    />
                  </div>
                </div>
                <div className={styles.formRow}>
                  <div className={styles.field} style={{ maxWidth: 135 }}>
                    <label className={styles.fieldLabel}>Divisão</label>
                    <select
                      className={styles.select}
                      value={expType}
                      onChange={(e) =>
                        setExpType(e.target.value as 'collective' | 'individual')
                      }
                    >
                      <option value="collective">Coletiva (igual)</option>
                      <option value="individual">Individual</option>
                    </select>
                  </div>
                  <div className={styles.field} style={{ maxWidth: 145 }}>
                    <label className={styles.fieldLabel}>Quem pagou</label>
                    <select
                      className={styles.select}
                      value={expPaidBy}
                      onChange={(e) => setExpPaidBy(e.target.value)}
                    >
                      {data.residentStats.map((r) => (
                        <option key={r.userId} value={r.userId}>
                          {r.displayName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field} style={{ maxWidth: 130 }}>
                    <label className={styles.fieldLabel}>Categoria</label>
                    <select
                      className={styles.select}
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value)}
                    >
                      <option value="casa">Casa</option>
                      <option value="mercado">Mercado</option>
                      <option value="contas">Contas</option>
                      <option value="limpeza">Limpeza</option>
                      <option value="pets">Pets</option>
                    </select>
                  </div>
                  {expType === 'individual' && (
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>Para quem?</label>
                      <select
                        className={styles.select}
                        value={expBeneficiary}
                        onChange={(e) => setExpBeneficiary(e.target.value)}
                      >
                        <option value="">Selecione...</option>
                        {data.residentStats.map((r) => (
                          <option key={r.userId} value={r.userId}>
                            {r.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <label className={styles.checkLabel}>
                  <input
                    type="checkbox"
                    checked={expMirrorFinance}
                    onChange={(e) => setExpMirrorFinance(e.target.checked)}
                  />
                  Espelhar minha cota no meu Finanças pessoal
                </label>
                <div>
                  <Button type="submit" size="sm">
                    Lançar despesa
                  </Button>
                </div>
              </form>
            </section>
          </div>

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>Contas da casa a vencer (Finanças do Hub)</span>
              <Link href="/financas" className={styles.inlineLink}>
                Abrir Finanças →
              </Link>
            </h2>
            {(data.householdBills?.recurring.length ?? 0) === 0 &&
            (data.householdBills?.pendingTransactions.length ?? 0) === 0 ? (
              <p className={styles.subtitle}>
                Nenhuma conta fixa ou lançamento pendente marcado como &ldquo;Casa&rdquo; no seu
                módulo Finanças.
              </p>
            ) : (
              <div className={styles.stackList}>
                {(data.householdBills?.recurring ?? []).map((b) => (
                  <div key={b.id} className={styles.listItem}>
                    <div>
                      <strong>{b.title}</strong>
                      <div className={styles.subtitle}>
                        Conta fixa · vence todo dia {b.dueDay} · {b.category}
                      </div>
                    </div>
                    <strong>{formatCentsToBrl(b.amountCents)}</strong>
                  </div>
                ))}
                {(data.householdBills?.pendingTransactions ?? []).map((tx) => (
                  <div key={tx.id} className={styles.listItem}>
                    <div>
                      <strong>{tx.title}</strong>
                      <div className={styles.subtitle}>
                        Pendente em {tx.txDate} · {tx.category}
                      </div>
                    </div>
                    <strong>{formatCentsToBrl(tx.amountCents)}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>Histórico de Despesas da Casa</h2>
            {data.expenses.length === 0 ? (
              <p className={styles.subtitle}>Nenhuma despesa registrada ainda.</p>
            ) : (
              data.expenses.map((exp) => (
                <div key={exp.id} className={styles.listItem}>
                  <div>
                    <strong>{exp.description}</strong>
                    <div className={styles.subtitle}>
                      Pago por {exp.paidByName} · {exp.expenseDate} ·{' '}
                      {exp.expenseType === 'collective'
                        ? 'Coletiva'
                        : `Para ${exp.beneficiaryName || 'individual'}`}
                    </div>
                  </div>
                  <div className={styles.inlineActions}>
                    <strong>{formatCentsToBrl(exp.amountCents)}</strong>
                    <span
                      className={
                        exp.status === 'settled' ? styles.urgencyBaixa : styles.urgencyNormal
                      }
                    >
                      {exp.status === 'settled' ? 'Quitada' : 'Pendente'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}

      {data && tab === 'journal' && (
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            <span>
              <Newspaper size={16} aria-hidden="true" /> Jornal da Casa
            </span>
            {!isResident && (
              <Button
                size="sm"
                disabled={generatingJournal}
                onClick={() => void handleGenerateTodayJournal()}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>{generatingJournal ? 'Gerando...' : 'Gerar edição de hoje'}</span>
              </Button>
            )}
          </h2>

          <div className={styles.tabBar}>
            {(
              [
                ['all', 'Tudo'],
                ['reports', 'Relatório Diário'],
                ['notices', 'Avisos'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`${styles.tabBtn} ${journalFilter === k ? styles.tabBtnActive : ''}`}
                onClick={() => setJournalFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <form className={styles.formRow} onSubmit={(e) => void handleAddNote(e)}>
            <div className={styles.field} style={{ maxWidth: 220 }}>
              <label className={styles.fieldLabel}>Título do aviso</label>
              <input
                className={styles.input}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ex.: Entrega amanhã"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Publicar aviso no Jornal</label>
              <input
                className={styles.input}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Escreva um recado para todos os moradores..."
                required
              />
            </div>
            <Button type="submit" size="sm">
              <Pin size={14} aria-hidden="true" /> Publicar
            </Button>
          </form>

          {journalTimeline.length === 0 ? (
            <p className={styles.subtitle}>
              Nenhuma edição ou aviso publicado ainda. Gere a edição de hoje ou deixe um recado
              acima.
            </p>
          ) : (
            <div className={styles.stackList}>
              {journalTimeline.map((entry) =>
                entry.kind === 'report' ? (
                  <article key={`rep-${entry.id}`} className={styles.journalBox}>
                    <div className={styles.listItemRow} style={{ marginBottom: 6 }}>
                      <span className={styles.journalMetaBadge}>Relatório Diário da Inara</span>
                      <span className={styles.statHint}>{entry.dateLabel}</span>
                    </div>
                    <div>{entry.content}</div>
                  </article>
                ) : (
                  <article key={`not-${entry.id}`} className={styles.listItem}>
                    <div>
                      <div className={styles.inlineActions} style={{ marginBottom: 4 }}>
                        <span className={styles.journalMetaBadge}>Aviso</span>
                        <strong>{entry.title}</strong>
                      </div>
                      <div className={styles.subtitle}>{entry.body}</div>
                    </div>
                    <span className={styles.statHint}>{entry.authorName}</span>
                  </article>
                )
              )}
            </div>
          )}
        </section>
      )}

      {data && tab === 'horarios' && isResident && (
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            <span>
              <Clock size={16} aria-hidden="true" /> Meus Horários
            </span>
          </h2>
          <p className={styles.subtitle}>
            Informe quando você está dormindo, trabalhando ou estudando para a Inara respeitar seus
            horários e distribuir tarefas com justiça.
          </p>
          <form className={styles.formRow} onSubmit={(e) => void handleAddResidentSchedule(e)}>
            <div className={styles.field} style={{ maxWidth: 140 }}>
              <label className={styles.fieldLabel}>Tipo</label>
              <select
                className={styles.select}
                value={schedType}
                onChange={(e) =>
                  setSchedType(e.target.value as 'sleep' | 'work' | 'study' | 'busy')
                }
              >
                <option value="work">Trabalho</option>
                <option value="sleep">Sono</option>
                <option value="study">Estudo</option>
                <option value="busy">Ocupado</option>
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Rótulo</label>
              <input
                className={styles.input}
                value={schedLabel}
                onChange={(e) => setSchedLabel(e.target.value)}
                placeholder="Ex.: Expediente"
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 110 }}>
              <label className={styles.fieldLabel}>Início</label>
              <input
                className={styles.input}
                type="time"
                value={schedStart}
                onChange={(e) => setSchedStart(e.target.value)}
              />
            </div>
            <div className={styles.field} style={{ maxWidth: 110 }}>
              <label className={styles.fieldLabel}>Fim</label>
              <input
                className={styles.input}
                type="time"
                value={schedEnd}
                onChange={(e) => setSchedEnd(e.target.value)}
              />
            </div>
            <div className={styles.field} style={{ minWidth: '100%' }}>
              <span className={styles.fieldLabel}>Dias</span>
              <div className={styles.chipRow}>
                {DOW_SHORT.map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    className={`${styles.miniBtn} ${schedDays.includes(idx) ? styles.miniBtnPrimary : ''}`}
                    onClick={() =>
                      setSchedDays((prev) =>
                        prev.includes(idx)
                          ? prev.length > 1
                            ? prev.filter((d) => d !== idx)
                            : prev
                          : [...prev, idx].sort()
                      )
                    }
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <Button type="submit" size="sm" disabled={availBusy}>
              Adicionar horário
            </Button>
          </form>

          {resSchedules.length === 0 ? (
            <p className={styles.subtitle}>Nenhum bloco de horário cadastrado ainda.</p>
          ) : (
            <div className={styles.stackList}>
              {resSchedules.map((sc, i) => (
                <div key={sc.id ?? i} className={styles.listItem}>
                  <div>
                    <strong>{sc.label}</strong> ({sc.startHhmm}–{sc.endHhmm})
                    <div className={styles.subtitle}>
                      {sc.daysOfWeek.map((d) => DOW_SHORT[d]).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={async () => {
                      const next = resSchedules.filter((_, idx) => idx !== i);
                      await fetch('/api/inara/morador/availability', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ schedules: next }),
                      });
                      await loadResidentAvailability();
                    }}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {data && tab === 'settings' && (
        <InaraSettingsPanel
          isResident={isResident}
          onNotify={notify}
          onDataChanged={() => void loadAll()}
        />
      )}

      {data && tab === 'pantry' && <InaraPantryPanel isResident={isResident} onNotify={notify} />}

      {data && tab === 'recipes' && !isResident && <InaraRecipesPanel onNotify={notify} />}

      {data && tab === 'chat' && !isResident && (
        <InaraChatPanel onNotify={notify} onDataChanged={() => void loadAll()} />
      )}
    </div>
  );
}
