import { addLogicalDays } from './time';
import type {
  DayStreakStatus,
  HabitEvent,
  HubSettings,
  LogicalDate,
  ModuleId,
  StreakDaySummary,
  StreakSnapshot,
} from './types';

export const DEFAULT_MODULE_WEIGHTS: Record<ModuleId, number> = {
  academia: 3,
  leitura: 2,
  avenca: 2,
  companero: 1,
  inara: 1,
  layers: 2,
  financas: 0,
};

export const DEFAULT_DAILY_FLOOR = 4;
export const DEFAULT_DAILY_FULL_GOAL = 7;
export const SHIELD_EVERY_DAYS = 5;
export const MAX_SHIELDS = 2;

export function createEmptyModulePoints(): Record<ModuleId, number> {
  return {
    companero: 0,
    academia: 0,
    leitura: 0,
    avenca: 0,
    inara: 0,
    layers: 0,
    financas: 0,
  };
}

/**
 * Computes daily points with anti-fraud capping per module:
 * logging the same module multiple times in one day never exceeds its configured daily weight.
 */
export function computeDayPoints(
  eventsForDay: HabitEvent[],
  weights: Record<ModuleId, number>
): { total: number; byModule: Record<ModuleId, number> } {
  const byModule = createEmptyModulePoints();

  for (const ev of eventsForDay) {
    const cap = weights[ev.moduleId] ?? 0;
    if (cap <= 0) continue;
    byModule[ev.moduleId] = Math.min(cap, byModule[ev.moduleId] + Math.max(0, ev.points));
  }

  const total = Object.values(byModule).reduce((sum, val) => sum + val, 0);
  return { total, byModule };
}

export interface EvaluateStreakInput {
  events: HabitEvent[];
  settings: HubSettings;
  logicalToday: LogicalDate;
  closedDates: LogicalDate[];
  seedStartDate: LogicalDate;
  historyDays?: number;
  protectedDates?: LogicalDate[];
}

export function evaluateStreak(input: EvaluateStreakInput): StreakSnapshot {
  const { events, settings, logicalToday, closedDates, seedStartDate, historyDays } = input;
  const { dailyFloor, dailyFullGoal, moduleWeights } = settings;
  const closedSet = new Set(closedDates);
  const protectedSet = new Set(input.protectedDates ?? []);

  const eventsByDate = new Map<LogicalDate, HabitEvent[]>();
  let earliestDate = seedStartDate;

  for (const ev of events) {
    const list = eventsByDate.get(ev.logicalDate);
    if (list) {
      list.push(ev);
    } else {
      eventsByDate.set(ev.logicalDate, [ev]);
    }
    if (ev.logicalDate < earliestDate) {
      earliestDate = ev.logicalDate;
    }
  }

  const isTodayClosed = closedSet.has(logicalToday);
  const startDate = earliestDate <= logicalToday ? earliestDate : logicalToday;
  const finalEvaluatedDate = isTodayClosed ? logicalToday : addLogicalDays(logicalToday, -1);

  let currentStreak = 0;
  let longestStreak = 0;
  let shields = 0;
  let daysTowardNextShield = 0;
  let lastShieldUsedDate: LogicalDate | null = null;

  const summaryByDate = new Map<LogicalDate, StreakDaySummary>();

  if (startDate <= finalEvaluatedDate) {
    let cursor = startDate;
    let safety = 0;
    while (cursor <= finalEvaluatedDate && safety < 730) {
      safety += 1;
      const dayEvents = eventsByDate.get(cursor) ?? [];
      const { total } = computeDayPoints(dayEvents, moduleWeights);

      let status: DayStreakStatus;
      let shieldEarned = false;
      let shieldUsed = false;
      let protectedByTimeOff = false;

      if (total >= dailyFloor) {
        currentStreak += 1;
        longestStreak = Math.max(longestStreak, currentStreak);
        daysTowardNextShield += 1;
        if (daysTowardNextShield >= SHIELD_EVERY_DAYS) {
          if (shields < MAX_SHIELDS) {
            shields += 1;
            shieldEarned = true;
          }
          daysTowardNextShield = 0;
        }
        status = total >= dailyFullGoal ? 'completed' : 'qualified';
      } else if (protectedSet.has(cursor)) {
        protectedByTimeOff = true;
        status = 'shielded';
      } else if (currentStreak > 0 && shields > 0) {
        shields -= 1;
        daysTowardNextShield = 0;
        shieldUsed = true;
        lastShieldUsedDate = cursor;
        status = 'shielded';
      } else {
        currentStreak = 0;
        daysTowardNextShield = 0;
        status = 'missed';
      }

      summaryByDate.set(cursor, {
        logicalDate: cursor,
        points: total,
        status,
        shieldEarned,
        shieldUsed,
        ...(protectedByTimeOff ? { protectedByTimeOff: true } : {}),
      });

      cursor = addLogicalDays(cursor, 1);
    }
  }

  const todayEvents = eventsByDate.get(logicalToday) ?? [];
  const todayCalc = computeDayPoints(todayEvents, moduleWeights);

  let displayStreak = currentStreak;
  let displayLongest = longestStreak;
  let displayShields = shields;
  let displayDaysTowardShield = daysTowardNextShield;
  let todayStatus: DayStreakStatus;

  if (isTodayClosed) {
    todayStatus = summaryByDate.get(logicalToday)?.status ?? 'missed';
  } else if (todayCalc.total >= dailyFloor) {
    displayStreak = currentStreak + 1;
    displayLongest = Math.max(longestStreak, displayStreak);
    const nextProgress = daysTowardNextShield + 1;
    let shieldEarned = false;
    if (nextProgress >= SHIELD_EVERY_DAYS) {
      if (shields < MAX_SHIELDS) {
        displayShields = shields + 1;
        shieldEarned = true;
      }
      displayDaysTowardShield = 0;
    } else {
      displayDaysTowardShield = nextProgress;
    }
    todayStatus = todayCalc.total >= dailyFullGoal ? 'completed' : 'qualified';
    summaryByDate.set(logicalToday, {
      logicalDate: logicalToday,
      points: todayCalc.total,
      status: todayStatus,
      shieldEarned,
      shieldUsed: false,
    });
  } else {
    todayStatus = 'in_progress';
    summaryByDate.set(logicalToday, {
      logicalDate: logicalToday,
      points: todayCalc.total,
      status: 'in_progress',
      shieldEarned: false,
      shieldUsed: false,
    });
  }

  const span = Math.max(1, Math.min(90, Math.round(historyDays ?? 7)));
  const recentDays: StreakDaySummary[] = [];
  for (let i = -(span - 1); i <= 0; i += 1) {
    const date = addLogicalDays(logicalToday, i);
    const existing = summaryByDate.get(date);
    if (existing) {
      recentDays.push(existing);
    } else {
      const { total } = computeDayPoints(eventsByDate.get(date) ?? [], moduleWeights);
      recentDays.push({
        logicalDate: date,
        points: total,
        status: date === logicalToday ? 'in_progress' : 'missed',
        shieldEarned: false,
        shieldUsed: false,
      });
    }
  }

  return {
    currentStreak: displayStreak,
    longestStreak: displayLongest,
    shields: displayShields,
    maxShields: MAX_SHIELDS,
    daysTowardNextShield: displayDaysTowardShield,
    shieldEveryDays: SHIELD_EVERY_DAYS,
    todayPoints: todayCalc.total,
    todayByModule: todayCalc.byModule,
    dailyFloor,
    dailyFullGoal,
    todayStatus,
    isTodayClosed,
    lastShieldUsedDate,
    recentDays,
  };
}
