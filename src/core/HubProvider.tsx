'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createId } from './id';
import { localNotificationDispatcher, type NotificationPayload } from './notifications';
import { hubRepository } from './repositories/localStorageRepository';
import { createInitialSeed } from './repositories/seed';
import { evaluateStreak } from './streak';
import { getLogicalDate, getSaoPauloClock } from './time';
import type {
  AvencaDayRecord,
  AvencaStep,
  Book,
  DayTurn,
  EnergyLevel,
  FinanceEntryType,
  Goal,
  GoalKind,
  GoalPeriod,
  HabitEvent,
  HubState,
  InaraAssignee,
  InaraRecurrence,
  LogicalDate,
  MealLabel,
  ModuleId,
  NotificationLogEntry,
  ReadingUnit,
  SatietyLevel,
  StreakSnapshot,
  WorkoutTurn,
  WorkoutType,
} from './types';

export interface SimulationFeedback {
  message: string;
  tone: 'neutral' | 'ok' | 'shield' | 'alert';
}

interface HubContextValue {
  state: HubState;
  hydrated: boolean;
  logicalToday: LogicalDate;
  realClock: ReturnType<typeof getSaoPauloClock>;
  streak: StreakSnapshot;
  lastSimFeedback: SimulationFeedback | null;
  clearSimFeedback: () => void;

  // Generic central event emitter (contract for all modules & external bridges)
  emitHabitEvent: (moduleId: ModuleId, label: string, pointsOverride?: number, sourceId?: string) => void;

  // Compañero
  addMeal: (input: { mealLabel: MealLabel; satiety: SatietyLevel; note: string }) => void;
  deleteMeal: (mealId: string) => void;

  // Academia
  addWorkout: (input: {
    type: WorkoutType;
    turn: WorkoutTurn;
    durationMinutes?: number;
    energy?: EnergyLevel;
    note: string;
  }) => void;
  deleteWorkout: (workoutId: string) => void;

  // Leitura
  logReading: (input: { unit: ReadingUnit; amount: number; note: string; bookId?: string }) => void;
  deleteReadingLog: (logId: string) => void;
  saveBook: (input: {
    id?: string;
    title: string;
    author: string;
    totalPages?: number;
    currentPage?: number;
  }) => void;
  finishCurrentBook: (bookId: string) => void;
  activateBook: (bookId: string) => void;

  // Avenca
  toggleAvencaStep: (stepId: string) => void;
  completeAvencaTurn: (turn: DayTurn) => void;
  addAvencaStep: (turn: DayTurn, title: string) => void;
  updateAvencaStep: (stepId: string, patch: Partial<Pick<AvencaStep, 'title' | 'turn'>>) => void;
  deleteAvencaStep: (stepId: string) => void;

  // Inara
  addInaraTask: (input: {
    title: string;
    recurrence: InaraRecurrence;
    assignee: InaraAssignee;
    dueDate: LogicalDate;
  }) => void;
  toggleInaraTask: (taskId: string) => void;
  deleteInaraTask: (taskId: string) => void;

  // Goals
  saveGoal: (input: {
    id?: string;
    title: string;
    kind: GoalKind;
    moduleId?: ModuleId;
    period?: GoalPeriod;
    target: number;
    current?: number;
    unit: string;
    deadline?: LogicalDate;
  }) => void;
  adjustGoalCurrent: (goalId: string, delta: number) => void;
  toggleGoalCompleted: (goalId: string) => void;
  deleteGoal: (goalId: string) => void;

  // Layers (simulated external bridge)
  simulateLayersLesson: (title?: string, durationMinutes?: number) => void;

  // Finanças (preview)
  addFinanceEntry: (input: {
    type: FinanceEntryType;
    description: string;
    amount: number;
    category: string;
  }) => void;
  deleteFinanceEntry: (entryId: string) => void;

  // Sistema / Admin local
  toggleModuleEnabled: (moduleId: ModuleId) => void;
  updateStreakThresholds: (dailyFloor: number, dailyFullGoal: number) => void;
  closeCurrentDay: () => void;
  advanceLogicalDay: (days?: number) => void;
  resetSimulatedDate: () => void;
  resetAllSeed: () => void;
  dispatchNotification: (payload: Omit<NotificationPayload, 'logicalDate'>) => NotificationLogEntry;
  clearNotificationLogs: () => void;
}

const HubContext = createContext<HubContextValue | null>(null);

function syncAvencaDayEvent(
  prevEvents: HabitEvent[],
  userId: string,
  logicalDate: LogicalDate,
  record: AvencaDayRecord,
  steps: AvencaStep[],
  maxWeight: number
): HabitEvent[] {
  const sourceId = `ave_${logicalDate}`;
  const filtered = prevEvents.filter((ev) => !(ev.moduleId === 'avenca' && ev.sourceId === sourceId));

  const validStepIds = new Set(steps.map((s) => s.id));
  const checkedValid = record.checkedStepIds.filter((id) => validStepIds.has(id));
  if (checkedValid.length === 0) {
    return filtered;
  }

  const morningSteps = steps.filter((s) => s.turn === 'manha');
  const nightSteps = steps.filter((s) => s.turn === 'noite');
  const morningComplete =
    morningSteps.length > 0 && morningSteps.every((s) => checkedValid.includes(s.id));
  const nightComplete =
    nightSteps.length > 0 && nightSteps.every((s) => checkedValid.includes(s.id));
  const anyTurnComplete = morningComplete || nightComplete || record.completedTurns.length > 0;

  const points = anyTurnComplete ? maxWeight : Math.min(1, maxWeight);
  const label = anyTurnComplete ? 'Turno completo' : `${checkedValid.length} passo(s) feito(s)`;

  return [
    ...filtered,
    {
      id: createId('ev'),
      userId,
      moduleId: 'avenca',
      logicalDate,
      points,
      label,
      createdAt: new Date().toISOString(),
      sourceId,
    },
  ];
}

export function HubProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<HubState>(() => createInitialSeed());
  const [hydrated, setHydrated] = useState(false);
  const [lastSimFeedback, setLastSimFeedback] = useState<SimulationFeedback | null>(null);

  useEffect(() => {
    const loaded = hubRepository.loadSync();
    setState(loaded);
    setHydrated(true);
  }, []);

  const commit = useCallback((updater: (prev: HubState) => HubState) => {
    setState((prev) => {
      const next = updater(prev);
      hubRepository.saveSync(next);
      return next;
    });
  }, []);

  const logicalToday = useMemo(
    () => getLogicalDate(new Date(), state.settings.simulatedDayOffset),
    [state.settings.simulatedDayOffset]
  );

  const realClock = useMemo(() => getSaoPauloClock(new Date()), []);

  const streak = useMemo(
    () =>
      evaluateStreak({
        events: state.events,
        settings: state.settings,
        logicalToday,
        closedDates: state.closedDates,
        seedStartDate: state.seedStartDate,
      }),
    [state.events, state.settings, logicalToday, state.closedDates, state.seedStartDate]
  );

  const emitHabitEvent = useCallback(
    (moduleId: ModuleId, label: string, pointsOverride?: number, sourceId?: string) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const weight = prev.settings.moduleWeights[moduleId] ?? 0;
        const points = typeof pointsOverride === 'number' ? pointsOverride : weight;
        if (points <= 0) return prev;
        const event: HabitEvent = {
          id: createId('ev'),
          userId: prev.user.id,
          moduleId,
          logicalDate: today,
          points,
          label,
          createdAt: new Date().toISOString(),
          sourceId,
        };
        return { ...prev, events: [...prev.events, event] };
      });
    },
    [commit]
  );

  /* ---------- Compañero ---------- */
  const addMeal = useCallback(
    (input: { mealLabel: MealLabel; satiety: SatietyLevel; note: string }) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const id = createId('ml');
        const entry = {
          id,
          userId: prev.user.id,
          logicalDate: today,
          mealLabel: input.mealLabel,
          satiety: input.satiety,
          note: input.note.trim(),
          createdAt: new Date().toISOString(),
        };
        const ev: HabitEvent = {
          id: createId('ev'),
          userId: prev.user.id,
          moduleId: 'companero',
          logicalDate: today,
          points: prev.settings.moduleWeights.companero,
          label: input.mealLabel,
          createdAt: entry.createdAt,
          sourceId: id,
        };
        return {
          ...prev,
          meals: [entry, ...prev.meals],
          events: [...prev.events, ev],
        };
      });
    },
    [commit]
  );

  const deleteMeal = useCallback(
    (mealId: string) => {
      commit((prev) => ({
        ...prev,
        meals: prev.meals.filter((m) => m.id !== mealId),
        events: prev.events.filter((ev) => !(ev.moduleId === 'companero' && ev.sourceId === mealId)),
      }));
    },
    [commit]
  );

  /* ---------- Academia ---------- */
  const addWorkout = useCallback(
    (input: {
      type: WorkoutType;
      turn: WorkoutTurn;
      durationMinutes?: number;
      energy?: EnergyLevel;
      note: string;
    }) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const id = createId('wk');
        const entry = {
          id,
          userId: prev.user.id,
          logicalDate: today,
          type: input.type,
          turn: input.turn,
          durationMinutes: input.durationMinutes,
          energy: input.energy,
          note: input.note.trim(),
          createdAt: new Date().toISOString(),
        };
        const ev: HabitEvent = {
          id: createId('ev'),
          userId: prev.user.id,
          moduleId: 'academia',
          logicalDate: today,
          points: prev.settings.moduleWeights.academia,
          label: input.type,
          createdAt: entry.createdAt,
          sourceId: id,
        };
        return {
          ...prev,
          workouts: [entry, ...prev.workouts],
          events: [...prev.events, ev],
        };
      });
    },
    [commit]
  );

  const deleteWorkout = useCallback(
    (workoutId: string) => {
      commit((prev) => ({
        ...prev,
        workouts: prev.workouts.filter((w) => w.id !== workoutId),
        events: prev.events.filter(
          (ev) => !(ev.moduleId === 'academia' && ev.sourceId === workoutId)
        ),
      }));
    },
    [commit]
  );

  /* ---------- Leitura ---------- */
  const logReading = useCallback(
    (input: { unit: ReadingUnit; amount: number; note: string; bookId?: string }) => {
      const amount = Math.max(1, Math.round(input.amount));
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const targetBook =
          prev.books.find((b) => b.id === input.bookId) ??
          prev.books.find((b) => b.status === 'reading') ??
          prev.books[0];
        if (!targetBook) return prev;

        const id = createId('rd');
        const entry = {
          id,
          userId: prev.user.id,
          bookId: targetBook.id,
          bookTitle: targetBook.title,
          logicalDate: today,
          unit: input.unit,
          amount,
          note: input.note.trim(),
          createdAt: new Date().toISOString(),
        };

        const books = prev.books.map((book) => {
          if (book.id !== targetBook.id || input.unit !== 'pages') return book;
          const nextPage = book.currentPage + amount;
          return {
            ...book,
            currentPage: book.totalPages ? Math.min(book.totalPages, nextPage) : nextPage,
          };
        });

        const ev: HabitEvent = {
          id: createId('ev'),
          userId: prev.user.id,
          moduleId: 'leitura',
          logicalDate: today,
          points: prev.settings.moduleWeights.leitura,
          label: input.unit === 'pages' ? `${amount} páginas` : `${amount} min`,
          createdAt: entry.createdAt,
          sourceId: id,
        };

        return {
          ...prev,
          books,
          readingLogs: [entry, ...prev.readingLogs],
          events: [...prev.events, ev],
        };
      });
    },
    [commit]
  );

  const deleteReadingLog = useCallback(
    (logId: string) => {
      commit((prev) => {
        const log = prev.readingLogs.find((r) => r.id === logId);
        const books =
          log && log.unit === 'pages'
            ? prev.books.map((b) =>
                b.id === log.bookId
                  ? { ...b, currentPage: Math.max(0, b.currentPage - log.amount) }
                  : b
              )
            : prev.books;
        return {
          ...prev,
          books,
          readingLogs: prev.readingLogs.filter((r) => r.id !== logId),
          events: prev.events.filter(
            (ev) => !(ev.moduleId === 'leitura' && ev.sourceId === logId)
          ),
        };
      });
    },
    [commit]
  );

  const saveBook = useCallback(
    (input: {
      id?: string;
      title: string;
      author: string;
      totalPages?: number;
      currentPage?: number;
    }) => {
      const title = input.title.trim();
      if (!title) return;
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        if (input.id) {
          return {
            ...prev,
            books: prev.books.map((b) =>
              b.id === input.id
                ? {
                    ...b,
                    title,
                    author: input.author.trim(),
                    totalPages: input.totalPages,
                    currentPage:
                      typeof input.currentPage === 'number'
                        ? Math.max(0, input.currentPage)
                        : b.currentPage,
                  }
                : b
            ),
          };
        }

        const newBook: Book = {
          id: createId('bk'),
          userId: prev.user.id,
          title,
          author: input.author.trim(),
          totalPages: input.totalPages,
          currentPage: Math.max(0, input.currentPage ?? 0),
          status: 'reading',
          startedAt: today,
        };
        // Mark previously active books as paused/finished? Keep only one active by marking others finished if at end, otherwise leave status alone and put new first.
        const updatedBooks = [newBook, ...prev.books];
        return { ...prev, books: updatedBooks };
      });
    },
    [commit]
  );

  const finishCurrentBook = useCallback(
    (bookId: string) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        return {
          ...prev,
          books: prev.books.map((b) =>
            b.id === bookId
              ? {
                  ...b,
                  status: 'finished',
                  currentPage: b.totalPages ?? b.currentPage,
                  finishedAt: today,
                }
              : b
          ),
        };
      });
    },
    [commit]
  );

  const activateBook = useCallback(
    (bookId: string) => {
      commit((prev) => {
        const target = prev.books.find((b) => b.id === bookId);
        if (!target) return prev;
        const reopened = { ...target, status: 'reading' as const, finishedAt: undefined };
        return {
          ...prev,
          books: [reopened, ...prev.books.filter((b) => b.id !== bookId)],
        };
      });
    },
    [commit]
  );

  /* ---------- Avenca ---------- */
  const toggleAvencaStep = useCallback(
    (stepId: string) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const existing: AvencaDayRecord = prev.avencaDays[today] ?? {
          logicalDate: today,
          checkedStepIds: [],
          completedTurns: [],
        };
        const isChecked = existing.checkedStepIds.includes(stepId);
        const checkedStepIds = isChecked
          ? existing.checkedStepIds.filter((id) => id !== stepId)
          : [...existing.checkedStepIds, stepId];

        const nextCompletedTurns: DayTurn[] = (['manha', 'noite'] as DayTurn[]).filter((turn) => {
          const turnSteps = prev.avencaSteps.filter((s) => s.turn === turn);
          return turnSteps.length > 0 && turnSteps.every((s) => checkedStepIds.includes(s.id));
        });

        const nextRecord: AvencaDayRecord = {
          logicalDate: today,
          checkedStepIds,
          completedTurns: nextCompletedTurns,
        };

        return {
          ...prev,
          avencaDays: { ...prev.avencaDays, [today]: nextRecord },
          events: syncAvencaDayEvent(
            prev.events,
            prev.user.id,
            today,
            nextRecord,
            prev.avencaSteps,
            prev.settings.moduleWeights.avenca
          ),
        };
      });
    },
    [commit]
  );

  const completeAvencaTurn = useCallback(
    (turn: DayTurn) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const turnSteps = prev.avencaSteps.filter((s) => s.turn === turn);
        if (turnSteps.length === 0) return prev;

        const existing: AvencaDayRecord = prev.avencaDays[today] ?? {
          logicalDate: today,
          checkedStepIds: [],
          completedTurns: [],
        };
        const checkedSet = new Set(existing.checkedStepIds);
        for (const step of turnSteps) checkedSet.add(step.id);

        const completedTurns = Array.from(new Set([...existing.completedTurns, turn]));
        const nextRecord: AvencaDayRecord = {
          logicalDate: today,
          checkedStepIds: Array.from(checkedSet),
          completedTurns,
        };

        return {
          ...prev,
          avencaDays: { ...prev.avencaDays, [today]: nextRecord },
          events: syncAvencaDayEvent(
            prev.events,
            prev.user.id,
            today,
            nextRecord,
            prev.avencaSteps,
            prev.settings.moduleWeights.avenca
          ),
        };
      });
    },
    [commit]
  );

  const addAvencaStep = useCallback(
    (turn: DayTurn, title: string) => {
      const clean = title.trim();
      if (!clean) return;
      commit((prev) => {
        const maxOrder = prev.avencaSteps
          .filter((s) => s.turn === turn)
          .reduce((m, s) => Math.max(m, s.order), 0);
        return {
          ...prev,
          avencaSteps: [
            ...prev.avencaSteps,
            { id: createId('av'), turn, title: clean, order: maxOrder + 1 },
          ],
        };
      });
    },
    [commit]
  );

  const updateAvencaStep = useCallback(
    (stepId: string, patch: Partial<Pick<AvencaStep, 'title' | 'turn'>>) => {
      commit((prev) => {
        const nextSteps = prev.avencaSteps.map((s) =>
          s.id === stepId
            ? {
                ...s,
                title: patch.title !== undefined ? patch.title.trim() || s.title : s.title,
                turn: patch.turn ?? s.turn,
              }
            : s
        );
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const record = prev.avencaDays[today];
        return {
          ...prev,
          avencaSteps: nextSteps,
          events: record
            ? syncAvencaDayEvent(
                prev.events,
                prev.user.id,
                today,
                record,
                nextSteps,
                prev.settings.moduleWeights.avenca
              )
            : prev.events,
        };
      });
    },
    [commit]
  );

  const deleteAvencaStep = useCallback(
    (stepId: string) => {
      commit((prev) => {
        const nextSteps = prev.avencaSteps.filter((s) => s.id !== stepId);
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const record = prev.avencaDays[today];
        if (!record) return { ...prev, avencaSteps: nextSteps };
        const nextRecord: AvencaDayRecord = {
          ...record,
          checkedStepIds: record.checkedStepIds.filter((id) => id !== stepId),
        };
        return {
          ...prev,
          avencaSteps: nextSteps,
          avencaDays: { ...prev.avencaDays, [today]: nextRecord },
          events: syncAvencaDayEvent(
            prev.events,
            prev.user.id,
            today,
            nextRecord,
            nextSteps,
            prev.settings.moduleWeights.avenca
          ),
        };
      });
    },
    [commit]
  );

  /* ---------- Inara ---------- */
  const addInaraTask = useCallback(
    (input: {
      title: string;
      recurrence: InaraRecurrence;
      assignee: InaraAssignee;
      dueDate: LogicalDate;
    }) => {
      const title = input.title.trim();
      if (!title) return;
      commit((prev) => ({
        ...prev,
        inaraTasks: [
          {
            id: createId('in'),
            title,
            recurrence: input.recurrence,
            assignee: input.assignee,
            dueDate: input.dueDate,
            completed: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.inaraTasks,
        ],
      }));
    },
    [commit]
  );

  const toggleInaraTask = useCallback(
    (taskId: string) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const target = prev.inaraTasks.find((t) => t.id === taskId);
        if (!target) return prev;
        const completing = !target.completed;
        const nowIso = new Date().toISOString();

        const inaraTasks = prev.inaraTasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                completed: completing,
                completedAt: completing ? nowIso : undefined,
                completedLogicalDate: completing ? today : undefined,
              }
            : t
        );

        let events = prev.events.filter(
          (ev) => !(ev.moduleId === 'inara' && ev.sourceId === taskId)
        );
        if (completing) {
          events = [
            ...events,
            {
              id: createId('ev'),
              userId: prev.user.id,
              moduleId: 'inara',
              logicalDate: today,
              points: prev.settings.moduleWeights.inara,
              label: target.title,
              createdAt: nowIso,
              sourceId: taskId,
            },
          ];
        }

        return { ...prev, inaraTasks, events };
      });
    },
    [commit]
  );

  const deleteInaraTask = useCallback(
    (taskId: string) => {
      commit((prev) => ({
        ...prev,
        inaraTasks: prev.inaraTasks.filter((t) => t.id !== taskId),
        events: prev.events.filter(
          (ev) => !(ev.moduleId === 'inara' && ev.sourceId === taskId)
        ),
      }));
    },
    [commit]
  );

  /* ---------- Goals ---------- */
  const saveGoal = useCallback(
    (input: {
      id?: string;
      title: string;
      kind: GoalKind;
      moduleId?: ModuleId;
      period?: GoalPeriod;
      target: number;
      current?: number;
      unit: string;
      deadline?: LogicalDate;
    }) => {
      const title = input.title.trim();
      if (!title) return;
      commit((prev) => {
        if (input.id) {
          return {
            ...prev,
            goals: prev.goals.map((g) =>
              g.id === input.id
                ? {
                    ...g,
                    title,
                    kind: input.kind,
                    moduleId: input.kind === 'frequency' ? input.moduleId : undefined,
                    period: input.kind === 'frequency' ? input.period ?? 'week' : undefined,
                    target: Math.max(1, Math.round(input.target)),
                    current:
                      input.kind === 'milestone'
                        ? Math.max(0, Math.round(input.current ?? g.current))
                        : 0,
                    unit: input.unit.trim() || (input.kind === 'frequency' ? 'dias' : 'un.'),
                    deadline: input.kind === 'milestone' ? input.deadline : undefined,
                  }
                : g
            ),
          };
        }

        const newGoal: Goal = {
          id: createId('gl'),
          userId: prev.user.id,
          title,
          kind: input.kind,
          moduleId: input.kind === 'frequency' ? input.moduleId ?? 'academia' : undefined,
          period: input.kind === 'frequency' ? input.period ?? 'week' : undefined,
          target: Math.max(1, Math.round(input.target)),
          current: input.kind === 'milestone' ? Math.max(0, Math.round(input.current ?? 0)) : 0,
          unit: input.unit.trim() || (input.kind === 'frequency' ? 'dias' : 'un.'),
          deadline: input.kind === 'milestone' ? input.deadline : undefined,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        return { ...prev, goals: [newGoal, ...prev.goals] };
      });
    },
    [commit]
  );

  const adjustGoalCurrent = useCallback(
    (goalId: string, delta: number) => {
      commit((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId || g.kind !== 'milestone') return g;
          const nextCurrent = Math.max(0, Math.min(g.target, g.current + delta));
          return { ...g, current: nextCurrent, completed: nextCurrent >= g.target };
        }),
      }));
    },
    [commit]
  );

  const toggleGoalCompleted = useCallback(
    (goalId: string) => {
      commit((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          const nextDone = !g.completed;
          return {
            ...g,
            completed: nextDone,
            current: g.kind === 'milestone' && nextDone ? g.target : g.current,
          };
        }),
      }));
    },
    [commit]
  );

  const deleteGoal = useCallback(
    (goalId: string) => {
      commit((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
      }));
    },
    [commit]
  );

  /* ---------- Layers (Simulated bridge) ---------- */
  const simulateLayersLesson = useCallback(
    (title = 'Aula concluída (simulada)', durationMinutes = 30) => {
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        const id = createId('lay');
        const createdAt = new Date().toISOString();
        const log = {
          id,
          userId: prev.user.id,
          logicalDate: today,
          title,
          durationMinutes,
          createdAt,
        };
        const ev: HabitEvent = {
          id: createId('ev'),
          userId: prev.user.id,
          moduleId: 'layers',
          logicalDate: today,
          points: prev.settings.moduleWeights.layers,
          label: title,
          createdAt,
          sourceId: id,
        };
        return {
          ...prev,
          layersLogs: [log, ...prev.layersLogs],
          events: [...prev.events, ev],
        };
      });
    },
    [commit]
  );

  /* ---------- Finanças (Preview) ---------- */
  const addFinanceEntry = useCallback(
    (input: {
      type: FinanceEntryType;
      description: string;
      amount: number;
      category: string;
    }) => {
      const description = input.description.trim();
      if (!description || !Number.isFinite(input.amount) || input.amount <= 0) return;
      commit((prev) => {
        const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
        return {
          ...prev,
          financeEntries: [
            {
              id: createId('fin'),
              userId: prev.user.id,
              logicalDate: today,
              type: input.type,
              description,
              amount: Math.round(input.amount * 100) / 100,
              category: input.category.trim() || 'Geral',
              createdAt: new Date().toISOString(),
            },
            ...prev.financeEntries,
          ],
        };
      });
    },
    [commit]
  );

  const deleteFinanceEntry = useCallback(
    (entryId: string) => {
      commit((prev) => ({
        ...prev,
        financeEntries: prev.financeEntries.filter((f) => f.id !== entryId),
      }));
    },
    [commit]
  );

  /* ---------- Sistema / Admin local ---------- */
  const toggleModuleEnabled = useCallback(
    (moduleId: ModuleId) => {
      commit((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          enabledModules: {
            ...prev.settings.enabledModules,
            [moduleId]: !prev.settings.enabledModules[moduleId],
          },
        },
      }));
    },
    [commit]
  );

  const updateStreakThresholds = useCallback(
    (dailyFloor: number, dailyFullGoal: number) => {
      const safeFloor = Math.max(1, Math.min(12, Math.round(dailyFloor)));
      const safeFull = Math.max(safeFloor, Math.min(15, Math.round(dailyFullGoal)));
      commit((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          dailyFloor: safeFloor,
          dailyFullGoal: safeFull,
        },
      }));
    },
    [commit]
  );

  const closeCurrentDay = useCallback(() => {
    setState((prev) => {
      const today = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
      if (prev.closedDates.includes(today)) {
        setLastSimFeedback({
          message: `O dia ${today} já está fechado.`,
          tone: 'neutral',
        });
        return prev;
      }

      const before = evaluateStreak({
        events: prev.events,
        settings: prev.settings,
        logicalToday: today,
        closedDates: prev.closedDates,
        seedStartDate: prev.seedStartDate,
      });

      const nextClosedDates = [...prev.closedDates, today];
      const next: HubState = { ...prev, closedDates: nextClosedDates };
      hubRepository.saveSync(next);

      const after = evaluateStreak({
        events: next.events,
        settings: next.settings,
        logicalToday: today,
        closedDates: next.closedDates,
        seedStartDate: next.seedStartDate,
      });

      if (after.todayStatus === 'shielded') {
        setLastSimFeedback({
          message: `Dia ${today} fechado abaixo do piso (${before.todayPoints}/${before.dailyFloor} pts). 1 escudo consumido automaticamente; streak preservado em ${after.currentStreak} dia(s).`,
          tone: 'shield',
        });
      } else if (after.todayStatus === 'missed') {
        setLastSimFeedback({
          message: `Dia ${today} fechado abaixo do piso (${before.todayPoints}/${before.dailyFloor} pts) e sem escudos. Streak reiniciado para 0.`,
          tone: 'alert',
        });
      } else {
        setLastSimFeedback({
          message: `Dia ${today} fechado com ${after.todayPoints} pts. Streak em ${after.currentStreak} dia(s) · Escudos ${after.shields}/${after.maxShields}.`,
          tone: 'ok',
        });
      }

      return next;
    });
  }, []);

  const advanceLogicalDay = useCallback((days = 1) => {
    setState((prev) => {
      const currentDay = getLogicalDate(new Date(), prev.settings.simulatedDayOffset);
      const closedDates = prev.closedDates.includes(currentDay)
        ? prev.closedDates
        : [...prev.closedDates, currentDay];

      const nextOffset = prev.settings.simulatedDayOffset + days;
      const nextDay = getLogicalDate(new Date(), nextOffset);

      const next: HubState = {
        ...prev,
        closedDates,
        settings: {
          ...prev.settings,
          simulatedDayOffset: nextOffset,
        },
      };
      hubRepository.saveSync(next);

      const afterPrevDay = evaluateStreak({
        events: next.events,
        settings: next.settings,
        logicalToday: currentDay,
        closedDates: next.closedDates,
        seedStartDate: next.seedStartDate,
      });

      if (afterPrevDay.todayStatus === 'shielded') {
        setLastSimFeedback({
          message: `Avançado para ${nextDay}. O dia anterior usou 1 escudo; streak preservado em ${afterPrevDay.currentStreak} dia(s).`,
          tone: 'shield',
        });
      } else if (afterPrevDay.todayStatus === 'missed') {
        setLastSimFeedback({
          message: `Avançado para ${nextDay}. Sem escudos disponíveis no dia anterior; streak reiniciado.`,
          tone: 'alert',
        });
      } else {
        setLastSimFeedback({
          message: `Avançado para ${nextDay} (offset +${nextOffset}d). Dia anterior cumprido.`,
          tone: 'ok',
        });
      }

      return next;
    });
  }, []);

  const resetSimulatedDate = useCallback(() => {
    commit((prev) => {
      const realToday = getLogicalDate(new Date(), 0);
      return {
        ...prev,
        closedDates: prev.closedDates.filter((d) => d < realToday),
        settings: {
          ...prev.settings,
          simulatedDayOffset: 0,
        },
      };
    });
    setLastSimFeedback({
      message: 'Data lógica restaurada para o dia real (America/Sao_Paulo).',
      tone: 'neutral',
    });
  }, [commit]);

  const resetAllSeed = useCallback(() => {
    const fresh = hubRepository.resetSync();
    setState(fresh);
    setLastSimFeedback({
      message: 'Dados restaurados para o seed inicial (streak 5, 1 escudo, hoje 1/4 pts).',
      tone: 'neutral',
    });
  }, []);

  const dispatchNotification = useCallback(
    (payload: Omit<NotificationPayload, 'logicalDate'>) => {
      const today = getLogicalDate(new Date(), state.settings.simulatedDayOffset);
      const entry = localNotificationDispatcher.send({ ...payload, logicalDate: today });
      commit((prev) => ({
        ...prev,
        notificationLogs: [entry, ...prev.notificationLogs].slice(0, 30),
      }));
      return entry;
    },
    [commit, state.settings.simulatedDayOffset]
  );

  const clearNotificationLogs = useCallback(() => {
    commit((prev) => ({ ...prev, notificationLogs: [] }));
  }, [commit]);

  const clearSimFeedback = useCallback(() => setLastSimFeedback(null), []);

  const value = useMemo<HubContextValue>(
    () => ({
      state,
      hydrated,
      logicalToday,
      realClock,
      streak,
      lastSimFeedback,
      clearSimFeedback,
      emitHabitEvent,
      addMeal,
      deleteMeal,
      addWorkout,
      deleteWorkout,
      logReading,
      deleteReadingLog,
      saveBook,
      finishCurrentBook,
      activateBook,
      toggleAvencaStep,
      completeAvencaTurn,
      addAvencaStep,
      updateAvencaStep,
      deleteAvencaStep,
      addInaraTask,
      toggleInaraTask,
      deleteInaraTask,
      saveGoal,
      adjustGoalCurrent,
      toggleGoalCompleted,
      deleteGoal,
      simulateLayersLesson,
      addFinanceEntry,
      deleteFinanceEntry,
      toggleModuleEnabled,
      updateStreakThresholds,
      closeCurrentDay,
      advanceLogicalDay,
      resetSimulatedDate,
      resetAllSeed,
      dispatchNotification,
      clearNotificationLogs,
    }),
    [
      state,
      hydrated,
      logicalToday,
      realClock,
      streak,
      lastSimFeedback,
      clearSimFeedback,
      emitHabitEvent,
      addMeal,
      deleteMeal,
      addWorkout,
      deleteWorkout,
      logReading,
      deleteReadingLog,
      saveBook,
      finishCurrentBook,
      activateBook,
      toggleAvencaStep,
      completeAvencaTurn,
      addAvencaStep,
      updateAvencaStep,
      deleteAvencaStep,
      addInaraTask,
      toggleInaraTask,
      deleteInaraTask,
      saveGoal,
      adjustGoalCurrent,
      toggleGoalCompleted,
      deleteGoal,
      simulateLayersLesson,
      addFinanceEntry,
      deleteFinanceEntry,
      toggleModuleEnabled,
      updateStreakThresholds,
      closeCurrentDay,
      advanceLogicalDay,
      resetSimulatedDate,
      resetAllSeed,
      dispatchNotification,
      clearNotificationLogs,
    ]
  );

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) {
    throw new Error('useHub must be used within HubProvider');
  }
  return ctx;
}
