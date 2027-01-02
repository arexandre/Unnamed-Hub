'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Coins,
  Home,
  ListChecks,
  Pin,
  Play,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { HubLoadingScreen } from '@/components/ui/HubLoadingScreen';
import { formatCentsToBrl } from '@/core/inara/settlement';
import type { BoardStatus } from '@/core/inara/roundRobin';
import { InaraPantryPanel } from './InaraPantryPanel';
import { InaraRecipesPanel } from './InaraRecipesPanel';
import { InaraChatPanel } from './InaraChatPanel';
import styles from './InaraWorkspace.module.scss';

export type InaraTabKey =
  | 'overview'
  | 'tasks'
  | 'shopping'
  | 'pantry'
  | 'recipes'
  | 'settlement'
  | 'mural'
  | 'chat'
  | 'config';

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
  updatedAt: string;
}

interface ExpenseItem {
  id: string;
  description: string;
  amountCents: number;
  expenseType: 'collective' | 'individual';
  paidByName: string;
  beneficiaryName: string | null;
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
  xpTotal: number;
  level: number;
  telegramLinked: boolean;
  telegramUsername: string;
}

interface HouseSettings {
  personaMode: 'acolhedora' | 'sindica' | 'relutante';
  sarcasmLevel: number;
  idleTimeMin: number;
  houseAddress: string;
  houseRules: string;
  customPersonaNotes: string;
}

interface ShortcutItem {
  id: string;
  command: string;
  title: string;
  responseText: string;
  isActive: boolean;
}

interface RoutineItem {
  id: string;
  routineKey: string;
  name: string;
  scheduleHhmm: string | null;
  isActive: boolean;
  lastRunAt: string | null;
}

interface AvailabilityItem {
  userId: string;
  displayName: string;
  status: 'available' | 'busy' | 'working' | 'sleeping' | 'away';
  label: string;
}

interface OverviewPayload {
  ok: boolean;
  currentUser: { id: string; displayName: string; role: string };
  tasks: TaskItem[];
  shopping: ShoppingItem[];
  notes: NoteItem[];
  expenses: ExpenseItem[];
  settlement: SettlementSummary;
  houseSettings: HouseSettings;
  residentStats: ResidentStat[];
  shortcuts: ShortcutItem[];
  routines: RoutineItem[];
  dailyJournal: { journalDate: string; content: string; weatherSummary: string } | null;
  householdAvailability: AvailabilityItem[];
}

const KANBAN_COLUMNS: Array<{ key: BoardStatus; label: string }> = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'todo', label: 'A Fazer' },
  { key: 'in_progress', label: 'Em Andamento' },
  { key: 'done', label: 'Concluídas' },
];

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

  // Form states
  const [taskTitle, setTaskTitle] = useState('');
  const [taskWeight, setTaskWeight] = useState(2);
  const [taskDue, setTaskDue] = useState('');
  const [taskAssignFair, setTaskAssignFair] = useState(true);

  const [shopName, setShopName] = useState('');
  const [shopCat, setShopCat] = useState('mercado');
  const [shopQty, setShopQty] = useState('');
  const [shopUrgency, setShopUrgency] = useState<'Alta' | 'Normal' | 'Baixa'>('Normal');
  const [shopSuggestions, setShopSuggestions] = useState<
    Array<{
      id: string;
      name: string;
      shoppingCategory: string;
      defaultUnit: string;
      defaultLocation: string;
      defaultOpenShelfLifeDays: number | null;
    }>
  >([]);

  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expType, setExpType] = useState<'collective' | 'individual'>('collective');
  const [expBeneficiary, setExpBeneficiary] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const [linkCode, setLinkCode] = useState<{ code: string; expiresAt: string } | null>(null);

  const [shortcutCmd, setShortcutCmd] = useState('');
  const [shortcutTitle, setShortcutTitle] = useState('');
  const [shortcutResp, setShortcutResp] = useState('');
  const [customRoutineName, setCustomRoutineName] = useState('');
  const [customRoutineHhmm, setCustomRoutineHhmm] = useState('14:00');

  const [settingsForm, setSettingsForm] = useState<HouseSettings>({
    personaMode: 'sindica',
    sarcasmLevel: 2,
    idleTimeMin: 180,
    houseAddress: '',
    houseRules: '',
    customPersonaNotes: '',
  });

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
        if (json.houseSettings) {
          setSettingsForm(json.houseSettings);
        }
      } else {
        notify('Não foi possível carregar os dados da casa.', 'err');
      }
    } catch {
      notify('Erro de conexão ao carregar Inara.', 'err');
    } finally {
      setLoading(false);
    }
  }, [apiRoot, notify]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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
    notify('Tarefas selecionadas concluídas com XP!');
    void loadAll();
  }

  async function handleAddShopping(e: React.FormEvent) {
    e.preventDefault();
    if (!shopName.trim()) return;
    const res = await fetch(`${apiRoot}/shopping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: shopName.trim(),
        category: shopCat,
        quantity: shopQty.trim(),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; item?: { id: string } };
    if (res.ok && json.item?.id && !isResident) {
      await fetch('/api/inara/shopping/meta', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: json.item.id, urgency: shopUrgency }),
      });
    }
    if (res.ok) {
      setShopName('');
      setShopQty('');
      notify('Item adicionado à lista!');
      void loadAll();
    } else {
      notify('Erro ao adicionar item.', 'err');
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

  async function handleClearCheckedShopping() {
    await fetch(`${apiRoot}/shopping`, { method: 'DELETE' });
    notify('Itens marcados limpos.');
    void loadAll();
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
        beneficiaryUserId: expType === 'individual' ? expBeneficiary || null : null,
      }),
    });
    if (res.ok) {
      setExpDesc('');
      setExpAmount('');
      notify('Despesa lançada!');
      void loadAll();
    } else {
      notify('Erro ao lançar despesa.', 'err');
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
      notify('Recado fixado no Mural!');
      void loadAll();
    }
  }

  async function handleGenerateLinkCode() {
    const endpoint = isResident
      ? '/api/inara/morador/telegram-link'
      : '/api/inara/telegram/link-code';
    const res = await fetch(endpoint, { method: 'POST' });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      expiresAt?: string;
    };
    if (res.ok && json.ok && json.code) {
      setLinkCode({ code: json.code, expiresAt: json.expiresAt || '' });
      notify('Código gerado! Válido por 10 minutos.');
    } else {
      notify('Erro ao gerar código.', 'err');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/inara/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsForm),
    });
    if (res.ok) {
      notify('Configurações da Inara salvas!');
      void loadAll();
    } else {
      notify('Erro ao salvar configurações.', 'err');
    }
  }

  async function handleAddShortcut(e: React.FormEvent) {
    e.preventDefault();
    if (!shortcutCmd.trim() || !shortcutResp.trim()) return;
    const res = await fetch('/api/inara/shortcuts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        command: shortcutCmd.trim(),
        title: shortcutTitle.trim() || shortcutCmd.trim(),
        responseText: shortcutResp.trim(),
      }),
    });
    if (res.ok) {
      setShortcutCmd('');
      setShortcutTitle('');
      setShortcutResp('');
      notify('Atalho salvo!');
      void loadAll();
    }
  }

  async function handleToggleRoutine(routineKey: string, isActive: boolean) {
    await fetch('/api/inara/routines', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routineKey, isActive: !isActive }),
    });
    void loadAll();
  }

  async function handleRunRoutineNow(routineKey: string) {
    const res = await fetch('/api/inara/routines/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routineKey }),
    });
    const json = (await res.json().catch(() => ({}))) as { summary?: string };
    notify(json.summary || 'Rotina executada!');
    void loadAll();
  }

  const openTasksCount = data?.tasks.filter((t) => t.boardStatus !== 'done').length ?? 0;
  const pendingShoppingCount = data?.shopping.filter((s) => !s.isChecked).length ?? 0;
  const myBalance = data?.settlement.balances.find(
    (b) => b.userId === data.currentUser.id
  );

  return (
    <div className={`${styles.page} ${isResident ? styles.residentPage : ''}`}>
      <div className={styles.headerRow}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>
            {isResident ? 'Inara · Portal do Morador' : 'Inara · Gestão da Casa'}
          </h1>
          <p className={styles.subtitle}>
            Organização justa, compras, acerto e assistente no Telegram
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
              ['overview', 'Visão Geral'],
              ['tasks', 'Tarefas'],
              ['shopping', 'Compras'],
              ['pantry', 'Despensa'],
              ['mural', 'Mural'],
              ['config', 'Telegram'],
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
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <Home size={16} aria-hidden="true" /> Disponibilidade da casa agora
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
              <span className={styles.statHint}>Kanban #0001 com Round-Robin</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Lista de compras</span>
              <span className={styles.statValue}>{pendingShoppingCount}</span>
              <span className={styles.statHint}>itens pendentes no mercado</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Seu saldo no acerto</span>
              <span className={styles.statValue}>
                {myBalance ? formatCentsToBrl(myBalance.netCents) : 'R$ 0,00'}
              </span>
              <span className={styles.statHint}>
                Total pendente na casa: {formatCentsToBrl(data.settlement.totalPendingCents)}
              </span>
            </div>
          </div>

          <div className={styles.twoCol}>
            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>
                <span>
                  <Sparkles size={16} aria-hidden="true" /> Jornal da Casa
                </span>
                {data.dailyJournal && (
                  <span className={styles.statHint}>{data.dailyJournal.journalDate}</span>
                )}
              </h2>
              <div className={styles.journalBox}>
                {data.dailyJournal
                  ? data.dailyJournal.content
                  : 'Nenhum Bom Dia gerado ainda hoje. Você pode disparar em Telegram & Casa > Rotinas.'}
              </div>
            </section>

            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>
                <span>✨ Hall of Fame (XP)</span>
              </h2>
              {data.residentStats.map((r, idx) => (
                <div key={r.userId} className={styles.leaderboardRow}>
                  <span>
                    {idx + 1}. <strong>{r.displayName}</strong> · Nível {r.level}
                  </span>
                  <span className={styles.xpBadge}>✨ {r.xpTotal} XP</span>
                </div>
              ))}
            </section>
          </div>

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <Pin size={16} aria-hidden="true" /> Mural Fixado
              </span>
            </h2>
            {data.notes.length === 0 ? (
              <p className={styles.subtitle}>Nenhum recado no mural ainda.</p>
            ) : (
              data.notes.slice(0, 4).map((n) => (
                <div key={n.id} className={styles.listItem}>
                  <div>
                    <strong>{n.title || 'Recado'}</strong>
                    <div className={styles.subtitle}>{n.body}</div>
                  </div>
                  <span className={styles.statHint}>{n.authorName}</span>
                </div>
              ))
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
              {selectedTaskIds.length > 0 && (
                <Button size="sm" onClick={() => void handleBatchComplete()}>
                  Concluir {selectedTaskIds.length} selecionada(s)
                </Button>
              )}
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
              <div className={styles.field} style={{ maxWidth: 110 }}>
                <label className={styles.fieldLabel}>Peso (1–5)</label>
                <select
                  className={styles.select}
                  value={taskWeight}
                  onChange={(e) => setTaskWeight(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5].map((w) => (
                    <option key={w} value={w}>
                      Peso {w} ({w * 5} XP)
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.field} style={{ maxWidth: 150 }}>
                <label className={styles.fieldLabel}>Vencimento</label>
                <input
                  className={styles.input}
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={taskAssignFair}
                  onChange={(e) => setTaskAssignFair(e.target.checked)}
                />
                Round-Robin justo
              </label>
              <Button type="submit" size="sm">
                Adicionar
              </Button>
            </form>
          </section>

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
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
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
                        <span>✨ {t.xpReward} XP</span>
                      </div>
                      <div className={styles.taskTitle}>{t.title}</div>
                      <div className={styles.taskMeta}>
                        <span>👤 {t.assignedToName || 'Sem dono'}</span>
                        {t.dueDate && <span>📅 {t.dueDate}</span>}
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
                                `Tarefa #${String(t.seqId).padStart(4, '0')} concluída (+${t.xpReward} XP)!`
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
                              void handleTaskPatch(
                                t,
                                { boardStatus: 'todo' },
                                'Tarefa reaberta e XP revertido.'
                              )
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
                              'Reatribuída via Round-Robin!'
                            )
                          }
                        >
                          Reatribuir
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() =>
                            void handleTaskPatch(
                              t,
                              { isArchived: true },
                              'Tarefa arquivada.'
                            )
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
            <Button size="sm" variant="ghost" onClick={() => void handleClearCheckedShopping()}>
              Limpar marcados
            </Button>
          </h2>

          <form className={styles.formRow} onSubmit={(e) => void handleAddShopping(e)}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Item</label>
              <input
                className={styles.input}
                value={shopName}
                onChange={(e) => {
                  const val = e.target.value;
                  setShopName(val);
                  if (!val.trim()) {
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
                placeholder="Ex.: Café, Detergente..."
                required
              />
              {shopSuggestions.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {shopSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setShopName(s.name);
                        setShopCat(s.shoppingCategory);
                        if (!shopQty.trim()) setShopQty(`1 ${s.defaultUnit}`);
                        setShopSuggestions([]);
                      }}
                      style={{ fontSize: '0.75rem', padding: '3px 8px', borderRadius: 999, border: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)', color: 'var(--text)', cursor: 'pointer' }}
                    >
                      {s.name} ({s.shoppingCategory})
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className={styles.field} style={{ maxWidth: 130 }}>
              <label className={styles.fieldLabel}>Categoria</label>
              <select
                className={styles.select}
                value={shopCat}
                onChange={(e) => setShopCat(e.target.value)}
              >
                <option value="mercado">Mercado</option>
                <option value="limpeza">Limpeza</option>
                <option value="hortifruti">Hortifruti</option>
                <option value="pets">Pets</option>
                <option value="farmacia">Farmácia</option>
                <option value="casa">Casa</option>
              </select>
            </div>
            <div className={styles.field} style={{ maxWidth: 110 }}>
              <label className={styles.fieldLabel}>Urgência</label>
              <select
                className={styles.select}
                value={shopUrgency}
                onChange={(e) =>
                  setShopUrgency(e.target.value as 'Alta' | 'Normal' | 'Baixa')
                }
              >
                <option value="Alta">Alta</option>
                <option value="Normal">Normal</option>
                <option value="Baixa">Baixa</option>
              </select>
            </div>
            <div className={styles.field} style={{ maxWidth: 110 }}>
              <label className={styles.fieldLabel}>Qtd.</label>
              <input
                className={styles.input}
                value={shopQty}
                onChange={(e) => setShopQty(e.target.value)}
                placeholder="2 un"
              />
            </div>
            <Button type="submit" size="sm">
              Adicionar
            </Button>
          </form>

          {data.shopping.map((item) => (
            <div key={item.id} className={styles.listItem}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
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
                  {item.quantity ? ` (${item.quantity})` : ''} · {item.category}
                </span>
              </label>
              <span
                className={
                  item.urgency === 'Alta'
                    ? styles.urgencyAlta
                    : item.urgency === 'Baixa'
                      ? styles.urgencyBaixa
                      : styles.urgencyNormal
                }
              >
                {item.urgency}
              </span>
            </div>
          ))}
        </section>
      )}

      {data && tab === 'settlement' && !isResident && (
        <>
          <div className={styles.twoCol}>
            <section className={styles.sectionCard}>
              <h2 className={styles.sectionTitle}>
                <span>
                  <Coins size={16} aria-hidden="true" /> Quem deve para quem
                </span>
                {data.settlement.totalPendingCents > 0 && (
                  <Button size="sm" onClick={() => void handleSettleExpenses()}>
                    Fechar mês / Quitar pendentes
                  </Button>
                )}
              </h2>
              {data.settlement.transfers.length === 0 ? (
                <p className={styles.subtitle}>Tudo quitado na casa!</p>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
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
              <form className={styles.formRow} onSubmit={(e) => void handleAddExpense(e)}>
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
                <div className={styles.field} style={{ maxWidth: 140 }}>
                  <label className={styles.fieldLabel}>Valor (R$)</label>
                  <input
                    className={styles.input}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="125,90"
                    required
                  />
                </div>
                <div className={styles.field} style={{ maxWidth: 140 }}>
                  <label className={styles.fieldLabel}>Tipo</label>
                  <select
                    className={styles.select}
                    value={expType}
                    onChange={(e) =>
                      setExpType(e.target.value as 'collective' | 'individual')
                    }
                  >
                    <option value="collective">Coletiva</option>
                    <option value="individual">Individual</option>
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
                <Button type="submit" size="sm">
                  Lançar
                </Button>
              </form>
            </section>
          </div>

          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>Histórico de Despesas</h2>
            {data.expenses.map((exp) => (
              <div key={exp.id} className={styles.listItem}>
                <div>
                  <strong>{exp.description}</strong>
                  <div className={styles.subtitle}>
                    Pago por {exp.paidByName} · {exp.expenseDate} ·{' '}
                    {exp.expenseType === 'collective' ? 'Coletiva' : `Para ${exp.beneficiaryName || 'individual'}`}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>{formatCentsToBrl(exp.amountCents)}</strong>
                  <span className={exp.status === 'settled' ? styles.urgencyBaixa : styles.urgencyNormal}>
                    {exp.status === 'settled' ? 'Quitada' : 'Pendente'}
                  </span>
                </div>
              </div>
            ))}
          </section>
        </>
      )}

      {data && tab === 'mural' && (
        <section className={styles.sectionCard}>
          <h2 className={styles.sectionTitle}>
            <span>
              <StickyNote size={16} aria-hidden="true" /> Mural da Casa
            </span>
          </h2>
          <form className={styles.formRow} onSubmit={(e) => void handleAddNote(e)}>
            <div className={styles.field} style={{ maxWidth: 220 }}>
              <label className={styles.fieldLabel}>Título</label>
              <input
                className={styles.input}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ex.: Aviso importante"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Recado</label>
              <input
                className={styles.input}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Escreva um recado para todos..."
                required
              />
            </div>
            <Button type="submit" size="sm">
              Fixar no Mural
            </Button>
          </form>

          {data.notes.map((n) => (
            <div key={n.id} className={styles.listItem}>
              <div>
                <strong>{n.title || 'Recado'}</strong>
                <div className={styles.subtitle}>{n.body}</div>
              </div>
              <span className={styles.statHint}>{n.authorName}</span>
            </div>
          ))}
        </section>
      )}

      {data && tab === 'config' && (
        <>
          <section className={styles.sectionCard}>
            <h2 className={styles.sectionTitle}>
              <span>
                <Bot size={16} aria-hidden="true" /> Vincular meu Telegram
              </span>
              <Button size="sm" onClick={() => void handleGenerateLinkCode()}>
                Gerar código /vincular
              </Button>
            </h2>
            <p className={styles.subtitle}>
              Gere um código temporário (10 min) e envie <code>/vincular CODIGO</code> no chat da
              Inara no Telegram.
            </p>
            {linkCode && (
              <div className={styles.codeBox}>/vincular {linkCode.code}</div>
            )}
            <div className={styles.availabilityGrid}>
              {data.residentStats.map((r) => (
                <div key={r.userId} className={styles.availChip}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <strong>{r.displayName}</strong>
                  <span>
                    {r.telegramLinked
                      ? `Vinculado (${r.telegramUsername || 'Telegram'})`
                      : 'Não vinculado'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {!isResident && (
            <>
              <section className={styles.sectionCard}>
                <h2 className={styles.sectionTitle}>Persona & Regras da Casa</h2>
                <form
                  style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                  onSubmit={(e) => void handleSaveSettings(e)}
                >
                  <div className={styles.formRow}>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>Modo de Persona</label>
                      <select
                        className={styles.select}
                        value={settingsForm.personaMode}
                        onChange={(e) =>
                          setSettingsForm((p) => ({
                            ...p,
                            personaMode: e.target.value as HouseSettings['personaMode'],
                          }))
                        }
                      >
                        <option value="acolhedora">Acolhedora</option>
                        <option value="sindica">Síndica</option>
                        <option value="relutante">Relutante (baixa energia)</option>
                      </select>
                    </div>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>
                        Termostato de Sarcasmo ({settingsForm.sarcasmLevel}/3)
                      </label>
                      <input
                        className={styles.input}
                        type="range"
                        min={0}
                        max={3}
                        value={settingsForm.sarcasmLevel}
                        onChange={(e) =>
                          setSettingsForm((p) => ({
                            ...p,
                            sarcasmLevel: Number(e.target.value),
                          }))
                        }
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>Ociosidade (min)</label>
                      <input
                        className={styles.input}
                        type="number"
                        min={30}
                        max={1440}
                        value={settingsForm.idleTimeMin}
                        onChange={(e) =>
                          setSettingsForm((p) => ({
                            ...p,
                            idleTimeMin: Number(e.target.value),
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Endereço da Casa</label>
                    <input
                      className={styles.input}
                      value={settingsForm.houseAddress}
                      onChange={(e) =>
                        setSettingsForm((p) => ({ ...p, houseAddress: e.target.value }))
                      }
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel}>Regras da Casa</label>
                    <textarea
                      className={styles.textarea}
                      value={settingsForm.houseRules}
                      onChange={(e) =>
                        setSettingsForm((p) => ({ ...p, houseRules: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <Button type="submit" size="sm">
                      Salvar configurações
                    </Button>
                  </div>
                </form>
              </section>

              <div className={styles.twoCol}>
                <section className={styles.sectionCard}>
                  <h2 className={styles.sectionTitle}>Atalhos Rápidos (!wifi, !pix...)</h2>
                  <form className={styles.formRow} onSubmit={(e) => void handleAddShortcut(e)}>
                    <div className={styles.field} style={{ maxWidth: 120 }}>
                      <label className={styles.fieldLabel}>Comando</label>
                      <input
                        className={styles.input}
                        value={shortcutCmd}
                        onChange={(e) => setShortcutCmd(e.target.value)}
                        placeholder="!wifi"
                        required
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>Título</label>
                      <input
                        className={styles.input}
                        value={shortcutTitle}
                        onChange={(e) => setShortcutTitle(e.target.value)}
                        placeholder="Wi-Fi da Casa"
                      />
                    </div>
                    <div className={styles.field} style={{ minWidth: '100%' }}>
                      <label className={styles.fieldLabel}>Resposta</label>
                      <input
                        className={styles.input}
                        value={shortcutResp}
                        onChange={(e) => setShortcutResp(e.target.value)}
                        placeholder="Rede: ... / Senha: ..."
                        required
                      />
                    </div>
                    <Button type="submit" size="sm">
                      Salvar atalho
                    </Button>
                  </form>

                  {data.shortcuts.map((s) => (
                    <div key={s.id} className={styles.listItem}>
                      <div>
                        <code>{s.command}</code> · <strong>{s.title}</strong>
                        <div className={styles.subtitle}>{s.responseText}</div>
                      </div>
                      <button
                        type="button"
                        className={styles.miniBtn}
                        onClick={() =>
                          void fetch(`/api/inara/shortcuts?id=${encodeURIComponent(s.id)}`, {
                            method: 'DELETE',
                          }).then(() => loadAll())
                        }
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </section>

                <section className={styles.sectionCard}>
                  <h2 className={styles.sectionTitle}>Rotinas Automáticas (Cron)</h2>
                  <form
                    className={styles.formRow}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!customRoutineName.trim()) return;
                      const res = await fetch('/api/inara/routines', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          name: customRoutineName.trim(),
                          scheduleHhmm: customRoutineHhmm,
                          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
                        }),
                      });
                      if (res.ok) {
                        setCustomRoutineName('');
                        notify('Rotina customizada criada!');
                        void loadAll();
                      }
                    }}
                  >
                    <div className={styles.field}>
                      <label className={styles.fieldLabel}>Nova rotina customizada</label>
                      <input
                        className={styles.input}
                        value={customRoutineName}
                        onChange={(e) => setCustomRoutineName(e.target.value)}
                        placeholder="Ex.: Colocar lixo na rua"
                      />
                    </div>
                    <div className={styles.field} style={{ maxWidth: 110 }}>
                      <label className={styles.fieldLabel}>Horário BRT</label>
                      <input
                        className={styles.input}
                        type="time"
                        value={customRoutineHhmm}
                        onChange={(e) => setCustomRoutineHhmm(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">
                      Criar rotina
                    </Button>
                  </form>

                  {data.routines.map((rt) => (
                    <div key={rt.id} className={styles.listItem}>
                      <div>
                        <strong>{rt.name}</strong>
                        <div className={styles.subtitle}>
                          {rt.scheduleHhmm ? `Horário: ${rt.scheduleHhmm} BRT` : 'Intervalo'} ·{' '}
                          {rt.isActive ? 'Ativa' : 'Pausada'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => void handleToggleRoutine(rt.routineKey, rt.isActive)}
                        >
                          {rt.isActive ? 'Pausar' : 'Ativar'}
                        </button>
                        <button
                          type="button"
                          className={`${styles.miniBtn} ${styles.miniBtnPrimary}`}
                          onClick={() => void handleRunRoutineNow(rt.routineKey)}
                        >
                          <Play size={11} aria-hidden="true" /> Executar agora
                        </button>
                        {rt.routineKey.startsWith('custom_') && (
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() =>
                              void fetch(
                                `/api/inara/routines?key=${encodeURIComponent(rt.routineKey)}`,
                                { method: 'DELETE' }
                              ).then(() => loadAll())
                            }
                          >
                            <Trash2 size={11} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </section>
              </div>
            </>
          )}
        </>
      )}

      {data && tab === 'pantry' && (
        <InaraPantryPanel isResident={isResident} onNotify={notify} />
      )}

      {data && tab === 'recipes' && !isResident && (
        <InaraRecipesPanel onNotify={notify} />
      )}

      {data && tab === 'chat' && !isResident && (
        <InaraChatPanel onNotify={notify} onDataChanged={() => void loadAll()} />
      )}
    </div>
  );
}
