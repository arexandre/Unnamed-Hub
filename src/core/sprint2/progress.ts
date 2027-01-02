import {
  computeDayPoints,
  DEFAULT_MODULE_WEIGHTS,
  evaluateStreak,
} from '../streak';
import { addLogicalDays } from '../time';
import type {
  HabitEvent,
  LogicalDate,
  ModuleId,
  StreakDaySummary,
  StreakSnapshot,
} from '../types';

export interface EvaluateProgressInput {
  events: HabitEvent[];
  dailyFloor: number;
  dailyFullGoal: number;
  logicalToday: LogicalDate;
  moduleWeights?: Partial<Record<ModuleId, number>>;
  enabledModules?: Partial<Record<ModuleId, boolean>>;
  protectedDates?: LogicalDate[];
}

export interface WeeklyProgressSummary {
  totalPoints: number;
  completedDays: number;
  qualifiedDays: number;
  shieldedDays: number;
  missedDays: number;
  activeDays: number;
}

export interface ModuleWeeklyStat {
  points: number;
  activeDays: number;
}

export interface ProgressEvaluation {
  snapshot: StreakSnapshot;
  days7: StreakDaySummary[];
  days30: StreakDaySummary[];
  firstEventDate: LogicalDate | null;
  weeklySummary: WeeklyProgressSummary;
  moduleTotals7d: Record<ModuleId, ModuleWeeklyStat>;
}

const ALL_MODULES: ModuleId[] = [
  'academia',
  'leitura',
  'avenca',
  'companero',
  'inara',
  'layers',
  'financas',
];

export function evaluateProgressFromEvents(
  input: EvaluateProgressInput
): ProgressEvaluation {
  const { events, dailyFloor, dailyFullGoal, logicalToday } = input;
  const moduleWeights: Record<ModuleId, number> = {
    ...DEFAULT_MODULE_WEIGHTS,
    ...(input.moduleWeights ?? {}),
  };
  const enabledModules: Record<ModuleId, boolean> = {
    academia: true,
    leitura: true,
    avenca: true,
    companero: true,
    inara: true,
    layers: true,
    financas: true,
    ...(input.enabledModules ?? {}),
  };

  let firstEventDate: LogicalDate | null = null;
  const eventsByDate = new Map<LogicalDate, HabitEvent[]>();

  for (const ev of events) {
    if (!firstEventDate || ev.logicalDate < firstEventDate) {
      firstEventDate = ev.logicalDate;
    }
    const list = eventsByDate.get(ev.logicalDate);
    if (list) list.push(ev);
    else eventsByDate.set(ev.logicalDate, [ev]);
  }

  const snapshot = evaluateStreak({
    events,
    settings: {
      dailyFloor,
      dailyFullGoal,
      simulatedDayOffset: 0,
      enabledModules,
      moduleWeights,
    },
    logicalToday,
    closedDates: [],
    seedStartDate: firstEventDate ?? logicalToday,
    historyDays: 30,
    protectedDates: input.protectedDates,
  });

  const days30 = snapshot.recentDays;
  const days7 = days30.slice(-7);

  const weeklySummary: WeeklyProgressSummary = {
    totalPoints: 0,
    completedDays: 0,
    qualifiedDays: 0,
    shieldedDays: 0,
    missedDays: 0,
    activeDays: 0,
  };

  for (const day of days7) {
    weeklySummary.totalPoints += day.points;
    if (day.points > 0) weeklySummary.activeDays += 1;
    if (day.status === 'completed') weeklySummary.completedDays += 1;
    else if (day.status === 'qualified') weeklySummary.qualifiedDays += 1;
    else if (day.status === 'shielded') weeklySummary.shieldedDays += 1;
    else if (day.status === 'missed') weeklySummary.missedDays += 1;
  }

  const moduleTotals7d = {} as Record<ModuleId, ModuleWeeklyStat>;
  for (const modId of ALL_MODULES) {
    moduleTotals7d[modId] = { points: 0, activeDays: 0 };
  }

  for (let i = -6; i <= 0; i += 1) {
    const date = addLogicalDays(logicalToday, i);
    const dayEvents = eventsByDate.get(date) ?? [];
    if (dayEvents.length === 0) continue;
    const { byModule } = computeDayPoints(dayEvents, moduleWeights);
    for (const modId of ALL_MODULES) {
      const pts = byModule[modId] ?? 0;
      const hadEvent = dayEvents.some((ev) => ev.moduleId === modId);
      if (pts > 0) {
        moduleTotals7d[modId].points += pts;
      }
      if (hadEvent) {
        moduleTotals7d[modId].activeDays += 1;
      }
    }
  }

  return {
    snapshot,
    days7,
    days30,
    firstEventDate,
    weeklySummary,
    moduleTotals7d,
  };
}
