import type { LogicalDate, ModuleId, StreakDaySummary, StreakSnapshot } from '../types';
import type { BioimpedanceComparison, GymBodyMetricRecord, WorkoutSlotKey } from './academia';
import type {
  MealSlotKey,
  NutritionLogSlot,
  NutritionSummary,
  NutritionTargets,
} from './companero';
import type { ReadingPeriodTotals } from './leitura';
import type { ModuleWeeklyStat, WeeklyProgressSummary } from './progress';

export type GoalModuleKey = 'academia' | 'leitura' | 'companero' | 'geral';
export type GoalPeriodType = 'daily' | 'weekly' | 'monthly' | 'total';
export type GoalStatus = 'active' | 'completed' | 'archived';

export interface D1Goal {
  id: string;
  userId: string;
  moduleKey: GoalModuleKey;
  title: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  periodType: GoalPeriodType;
  deadlineDate: string | null;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TodayModulesSummary {
  academia: {
    creatineDone: boolean;
    creatineEventId: string | null;
    workoutsCount: number;
    latestSplit: string | null;
    weeklyCount: number;
  };
  leitura: {
    activeBookId: string | null;
    activeBookTitle: string | null;
    activeBookCurrentPage: number;
    activeBookTotalPages: number | null;
    pagesToday: number;
    sessionsToday: number;
  };
  companero: {
    totalKcal: number;
    dailyKcalBase: number;
    bonusKcalReserve: number;
    totalProteinG: number;
    proteinGTarget: number;
    totalWaterMl: number;
    waterMlTarget: number;
    mealsCount: number;
  };
  avenca?: {
    currentShift: 'manha' | 'noite';
    manhaDone: boolean;
    noiteDone: boolean;
    manhaLogId: string | null;
    noiteLogId: string | null;
    manhaStepsTotal: number;
    noiteStepsTotal: number;
  };
  inara?: {
    pendingCount: number;
    overdueCount: number;
    todayTasks: {
      id: string;
      title: string;
      area: string;
      dueDate: string | null;
      priority: 'low' | 'normal' | 'high';
    }[];
  };
}

import type {
  TimeOffInput,
  UserAvailabilityEvaluation,
} from '../calendar/availabilityEngine';
import type {
  AllModuleRules,
  BonusProgressResult,
  DayEvaluationResult,
  StreakRulesConfig,
} from '../rules/moduleRules';

export interface AgendaPreviewItem {
  id: string;
  title: string;
  meta: string;
  href: string;
  tone: 'primary' | 'green' | 'red' | 'ochre';
}

export interface ProgressApiResponse {
  ok: true;
  logicalToday: LogicalDate;
  streak: StreakSnapshot;
  days7: StreakDaySummary[];
  days30: StreakDaySummary[];
  firstEventDate: LogicalDate | null;
  weeklySummary: WeeklyProgressSummary;
  moduleTotals7d: Record<ModuleId, ModuleWeeklyStat>;
  activeGoals: D1Goal[];
  todayModulesSummary: TodayModulesSummary;
  streakRules?: StreakRulesConfig;
  moduleRules?: AllModuleRules;
  dayEvaluation?: DayEvaluationResult;
  bonusProgress?: BonusProgressResult;
  quickRailPresets?: D1NutritionPreset[];
  currentAvailability?: UserAvailabilityEvaluation;
  todayTimeOff?: TimeOffInput | null;
  agendaPreview?: {
    today: AgendaPreviewItem[];
    tomorrow: AgendaPreviewItem[];
  };
  upcomingFinanceBills?: {
    billId: string;
    title: string;
    dueDate: string;
    amountCents: number;
    daysUntilDue: number;
  }[];
}

export interface D1GymWorkout {
  id: string;
  businessDate: LogicalDate;
  sessionSlot: WorkoutSlotKey;
  splitLabel: string;
  durationMin: number | null;
  cardioMin: number | null;
  notes: string;
  habitEventId: string | null;
  createdAt: string;
}

export interface AcademiaApiResponse {
  ok: true;
  logicalToday: LogicalDate;
  creatineToday: {
    done: boolean;
    eventId: string | null;
    clientEventId: string | null;
  };
  workouts: D1GymWorkout[];
  weeklyCount: number;
  todayCount: number;
  bodyMetrics: GymBodyMetricRecord[];
  bioComparison: BioimpedanceComparison;
}

export type BookStatus = 'reading' | 'want' | 'done' | 'paused';

export interface D1Book {
  id: string;
  title: string;
  author: string;
  totalPages: number | null;
  currentPage: number;
  status: BookStatus;
  rating: number | null;
  notes: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface D1ReadingSession {
  id: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  businessDate: LogicalDate;
  pagesRead: number;
  endPage: number;
  minutes: number | null;
  note: string;
  habitEventId: string | null;
  createdAt: string;
}

export interface LeituraApiResponse {
  ok: true;
  logicalToday: LogicalDate;
  books: D1Book[];
  sessions: D1ReadingSession[];
  totals: ReadingPeriodTotals;
}

export interface D1NutritionLog {
  id: string;
  businessDate: LogicalDate;
  logType: 'meal' | 'water';
  mealSlot: NutritionLogSlot;
  title: string;
  kcal: number;
  proteinG: number;
  waterMl: number;
  habitEventId: string | null;
  createdAt: string;
}

export interface D1NutritionPreset {
  id: string;
  title: string;
  mealSlot: MealSlotKey;
  kcal: number;
  proteinG: number;
  useCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompaneroApiResponse {
  ok: true;
  businessDate: LogicalDate;
  targets: NutritionTargets;
  summary: NutritionSummary;
  logs: D1NutritionLog[];
  presets: D1NutritionPreset[];
}
