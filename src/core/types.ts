export type UserRole = 'owner' | 'resident' | 'admin';

export type ModuleId =
  | 'companero'
  | 'academia'
  | 'leitura'
  | 'avenca'
  | 'inara'
  | 'layers'
  | 'financas';

export type ModuleTier = 'mvp' | 'bridge' | 'preview';

export type LogicalDate = string; // YYYY-MM-DD in America/Sao_Paulo with 04:00 cutoff

export type DayTurn = 'manha' | 'noite';

export type NotificationChannel = 'telegram' | 'email_apps_script' | 'whatsapp_muse';

export interface UserProfile {
  id: string;
  name: string;
  role: UserRole;
}

export interface ModuleDefinition {
  id: ModuleId;
  name: string;
  shortName: string;
  description: string;
  route: string;
  tier: ModuleTier;
  defaultWeight: number;
  defaultEnabled: boolean;
  /** Whether the module participates in daily streak points */
  countsForStreak: boolean;
}

export interface HubSettings {
  dailyFloor: number;
  dailyFullGoal: number;
  simulatedDayOffset: number;
  enabledModules: Record<ModuleId, boolean>;
  moduleWeights: Record<ModuleId, number>;
}

export interface HabitEvent {
  id: string;
  userId: string;
  moduleId: ModuleId;
  logicalDate: LogicalDate;
  points: number;
  label: string;
  createdAt: string; // ISO UTC timestamp
  /** Optional link to the originating domain item so deletions stay synchronized */
  sourceId?: string;
}

export type DayStreakStatus = 'completed' | 'qualified' | 'shielded' | 'missed' | 'in_progress';

export interface StreakDaySummary {
  logicalDate: LogicalDate;
  points: number;
  status: DayStreakStatus;
  shieldEarned: boolean;
  shieldUsed: boolean;
  protectedByTimeOff?: boolean;
}

export interface StreakSnapshot {
  currentStreak: number;
  longestStreak: number;
  shields: number;
  maxShields: number;
  daysTowardNextShield: number;
  shieldEveryDays: number;
  todayPoints: number;
  todayByModule: Record<ModuleId, number>;
  dailyFloor: number;
  dailyFullGoal: number;
  todayStatus: DayStreakStatus;
  isTodayClosed: boolean;
  lastShieldUsedDate: LogicalDate | null;
  recentDays: StreakDaySummary[];
}

export interface NotificationLogEntry {
  id: string;
  channel: NotificationChannel;
  subject: string;
  body: string;
  createdAt: string;
  logicalDate: LogicalDate;
  status: 'simulated' | 'disabled';
}

/* ---------- Domain Models ---------- */

export type GoalKind = 'frequency' | 'milestone';
export type GoalPeriod = 'week' | 'month';

export interface Goal {
  id: string;
  userId: string;
  title: string;
  kind: GoalKind;
  moduleId?: ModuleId; // Required when kind === 'frequency'
  period?: GoalPeriod; // Required when kind === 'frequency'
  target: number;
  current: number; // Used for manual milestones
  unit: string;
  deadline?: LogicalDate;
  completed: boolean;
  createdAt: string;
}

export type MealLabel = 'Café da manhã' | 'Almoço' | 'Lanche' | 'Jantar' | 'Outro';
export type SatietyLevel = 1 | 2 | 3 | 4;

export interface MealEntry {
  id: string;
  userId: string;
  logicalDate: LogicalDate;
  mealLabel: MealLabel;
  satiety: SatietyLevel;
  note: string;
  createdAt: string;
}

export type WorkoutType =
  | 'Inferiores'
  | 'Superiores'
  | 'Cardio'
  | 'Full body'
  | 'Descanso planejado';

export type WorkoutTurn = 'Manhã' | 'Tarde' | 'Noite';
export type EnergyLevel = 'Baixa' | 'Normal' | 'Alta';

export interface WorkoutEntry {
  id: string;
  userId: string;
  logicalDate: LogicalDate;
  type: WorkoutType;
  turn: WorkoutTurn;
  durationMinutes?: number;
  energy?: EnergyLevel;
  note: string;
  createdAt: string;
}

export interface Book {
  id: string;
  userId: string;
  title: string;
  author: string;
  totalPages?: number;
  currentPage: number;
  status: 'reading' | 'finished';
  startedAt: LogicalDate;
  finishedAt?: LogicalDate;
}

export type ReadingUnit = 'pages' | 'minutes';

export interface ReadingLog {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  logicalDate: LogicalDate;
  unit: ReadingUnit;
  amount: number;
  note: string;
  createdAt: string;
}

export interface AvencaStep {
  id: string;
  turn: DayTurn;
  title: string;
  order: number;
}

export interface AvencaDayRecord {
  logicalDate: LogicalDate;
  checkedStepIds: string[];
  completedTurns: DayTurn[];
}

export type InaraRecurrence = 'Diária' | 'Semanal' | 'Quinzenal' | 'Pontual';
export type InaraAssignee = 'Você' | 'Morador';

export interface InaraTask {
  id: string;
  title: string;
  recurrence: InaraRecurrence;
  assignee: InaraAssignee;
  dueDate: LogicalDate;
  completed: boolean;
  completedAt?: string;
  completedLogicalDate?: LogicalDate;
  createdAt: string;
}

export interface LayersLessonLog {
  id: string;
  userId: string;
  logicalDate: LogicalDate;
  title: string;
  durationMinutes: number;
  createdAt: string;
}

export type FinanceEntryType = 'expense' | 'saving';

export interface FinanceEntry {
  id: string;
  userId: string;
  logicalDate: LogicalDate;
  type: FinanceEntryType;
  description: string;
  amount: number;
  category: string;
  createdAt: string;
}

export interface HubState {
  schemaVersion: number;
  user: UserProfile;
  seedStartDate: LogicalDate;
  closedDates: LogicalDate[];
  settings: HubSettings;
  events: HabitEvent[];
  goals: Goal[];
  meals: MealEntry[];
  workouts: WorkoutEntry[];
  books: Book[];
  readingLogs: ReadingLog[];
  avencaSteps: AvencaStep[];
  avencaDays: Record<LogicalDate, AvencaDayRecord>;
  inaraTasks: InaraTask[];
  layersLogs: LayersLessonLog[];
  financeEntries: FinanceEntry[];
  notificationLogs: NotificationLogEntry[];
}
