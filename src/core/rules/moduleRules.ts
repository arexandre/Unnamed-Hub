export type ObligationLevel = 'mandatory' | 'optional' | 'off';
export type RuleModuleKey = 'academia' | 'avenca' | 'companero' | 'leitura' | 'inara';
export type AcademiaSessionSlot = 'manha' | 'tarde' | 'noite' | 'livre';
export type CompaneroDayType = 'default' | 'double_training' | 'weekend_rest';
export type DayStreakStatus =
  | 'below_floor'
  | 'floor_met'
  | 'ideal_met'
  | 'protected_time_off';

export interface StreakRulesConfig {
  floorPoints: number;
  idealPoints: number;
  requireMandatoryForFloor: boolean;
  bonusShieldEnabled: boolean;
  bonusIdealDaysForShield: number;
  maxShields: number;
  customRewardEnabled: boolean;
  customRewardTitle: string;
  customRewardTargetDays: number;
  customRewardRedeemedCount: number;
}

export const DEFAULT_STREAK_RULES: StreakRulesConfig = {
  floorPoints: 3,
  idealPoints: 7,
  requireMandatoryForFloor: true,
  bonusShieldEnabled: true,
  bonusIdealDaysForShield: 5,
  maxShields: 3,
  customRewardEnabled: false,
  customRewardTitle: '',
  customRewardTargetDays: 7,
  customRewardRedeemedCount: 0,
};

export interface AcademiaPlannedSession {
  id: string;
  label: string;
  split: string;
  time: string;
  slot: AcademiaSessionSlot;
  obligation: ObligationLevel;
  points: number;
}

export interface AcademiaDaySchedule {
  dayOfWeek: number; // 0 = Dom .. 6 = Sáb
  sessions: AcademiaPlannedSession[];
}

export interface AcademiaModuleRule {
  creatineObligation: ObligationLevel;
  creatineTime: string;
  creatinePoints: number;
  weeklySchedule: AcademiaDaySchedule[];
}

export const DEFAULT_ACADEMIA_RULE: AcademiaModuleRule = {
  creatineObligation: 'mandatory',
  creatineTime: '08:00',
  creatinePoints: 1,
  weeklySchedule: [
    { dayOfWeek: 0, sessions: [] },
    {
      dayOfWeek: 1,
      sessions: [
        {
          id: 'def_mon_1',
          label: 'Treino A',
          split: 'Superiores',
          time: '07:00',
          slot: 'manha',
          obligation: 'mandatory',
          points: 2,
        },
      ],
    },
    { dayOfWeek: 2, sessions: [] },
    {
      dayOfWeek: 3,
      sessions: [
        {
          id: 'def_wed_1',
          label: 'Treino B',
          split: 'Inferiores',
          time: '07:00',
          slot: 'manha',
          obligation: 'mandatory',
          points: 2,
        },
      ],
    },
    { dayOfWeek: 4, sessions: [] },
    {
      dayOfWeek: 5,
      sessions: [
        {
          id: 'def_fri_1',
          label: 'Treino C',
          split: 'Full Body',
          time: '07:00',
          slot: 'manha',
          obligation: 'mandatory',
          points: 2,
        },
      ],
    },
    { dayOfWeek: 6, sessions: [] },
  ],
};

export interface AvencaModuleRule {
  manhaObligation: ObligationLevel;
  manhaTime: string;
  manhaPoints: number;
  noiteObligation: ObligationLevel;
  noiteTime: string;
  noitePoints: number;
  recoveryModeMinimumSteps: number;
}

export const DEFAULT_AVENCA_RULE: AvencaModuleRule = {
  manhaObligation: 'mandatory',
  manhaTime: '07:15',
  manhaPoints: 1,
  noiteObligation: 'mandatory',
  noiteTime: '21:30',
  noitePoints: 2,
  recoveryModeMinimumSteps: 1,
};

export interface CompaneroDayTarget {
  dailyKcalBase: number;
  bonusKcalReserve: number;
  proteinGTarget: number;
  waterMlTarget: number;
}

export interface CompaneroModuleRule {
  waterObligation: ObligationLevel;
  waterPoints: number;
  proteinObligation: ObligationLevel;
  proteinPoints: number;
  autoEnableBonusReserveOnWeekend: boolean;
  dayTypeTargets: Record<CompaneroDayType, CompaneroDayTarget>;
}

export const DEFAULT_COMPANERO_RULE: CompaneroModuleRule = {
  waterObligation: 'mandatory',
  waterPoints: 1,
  proteinObligation: 'optional',
  proteinPoints: 2,
  autoEnableBonusReserveOnWeekend: true,
  dayTypeTargets: {
    default: {
      dailyKcalBase: 2000,
      bonusKcalReserve: 300,
      proteinGTarget: 140,
      waterMlTarget: 2500,
    },
    double_training: {
      dailyKcalBase: 2350,
      bonusKcalReserve: 350,
      proteinGTarget: 165,
      waterMlTarget: 3200,
    },
    weekend_rest: {
      dailyKcalBase: 1900,
      bonusKcalReserve: 450,
      proteinGTarget: 130,
      waterMlTarget: 2200,
    },
  },
};

export interface LeituraModuleRule {
  mode: 'daily' | 'weekly';
  weeklySessionsTarget: number;
  weeklyPagesTarget: number;
  dailyMinutesTarget: number;
  obligation: ObligationLevel;
  preferredTime: string;
  points: number;
}

export const DEFAULT_LEITURA_RULE: LeituraModuleRule = {
  mode: 'weekly',
  weeklySessionsTarget: 4,
  weeklyPagesTarget: 80,
  dailyMinutesTarget: 20,
  obligation: 'optional',
  preferredTime: '22:00',
  points: 1,
};

export interface InaraModuleRule {
  streakRole: 'bonus_only' | 'mandatory_when_due' | 'off';
  pointsPerTask: number;
  maxDailyPoints: number;
  visibleAreasOnHome: string[];
}

export const DEFAULT_INARA_RULE: InaraModuleRule = {
  streakRole: 'bonus_only',
  pointsPerTask: 1,
  maxDailyPoints: 2,
  visibleAreasOnHome: [],
};

export interface AllModuleRules {
  academia: AcademiaModuleRule;
  avenca: AvencaModuleRule;
  companero: CompaneroModuleRule;
  leitura: LeituraModuleRule;
  inara: InaraModuleRule;
}

export const DEFAULT_ALL_MODULE_RULES: AllModuleRules = {
  academia: DEFAULT_ACADEMIA_RULE,
  avenca: DEFAULT_AVENCA_RULE,
  companero: DEFAULT_COMPANERO_RULE,
  leitura: DEFAULT_LEITURA_RULE,
  inara: DEFAULT_INARA_RULE,
};

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeObligation(val: unknown, fallback: ObligationLevel): ObligationLevel {
  if (val === 'mandatory' || val === 'optional' || val === 'off') return val;
  return fallback;
}

function normalizeHhmm(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 12 * 60;
  return h * 60 + m;
}

export function getRuleWeekday(businessDate: string): number {
  const [y, m, d] = businessDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function normalizeStreakRules(raw: unknown): StreakRulesConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STREAK_RULES };
  const obj = raw as Record<string, unknown>;
  const floorPoints = clampInt(
    obj.floorPoints ?? obj.floor_points,
    DEFAULT_STREAK_RULES.floorPoints,
    1,
    30
  );
  const idealPointsRaw = clampInt(
    obj.idealPoints ?? obj.ideal_points,
    DEFAULT_STREAK_RULES.idealPoints,
    1,
    40
  );
  const idealPoints = Math.max(floorPoints, idealPointsRaw);

  const reqVal = obj.requireMandatoryForFloor ?? obj.require_mandatory_for_floor;
  const requireMandatoryForFloor =
    typeof reqVal === 'boolean'
      ? reqVal
      : typeof reqVal === 'number'
      ? reqVal === 1
      : DEFAULT_STREAK_RULES.requireMandatoryForFloor;

  const shieldEn = obj.bonusShieldEnabled ?? obj.bonus_shield_enabled;
  const bonusShieldEnabled =
    typeof shieldEn === 'boolean'
      ? shieldEn
      : typeof shieldEn === 'number'
      ? shieldEn === 1
      : DEFAULT_STREAK_RULES.bonusShieldEnabled;

  const rewardEn = obj.customRewardEnabled ?? obj.custom_reward_enabled;
  const customRewardEnabled =
    typeof rewardEn === 'boolean'
      ? rewardEn
      : typeof rewardEn === 'number'
      ? rewardEn === 1
      : DEFAULT_STREAK_RULES.customRewardEnabled;

  const rawTitle = obj.customRewardTitle ?? obj.custom_reward_title;
  const customRewardTitle =
    typeof rawTitle === 'string' ? rawTitle.trim().slice(0, 80) : '';

  return {
    floorPoints,
    idealPoints,
    requireMandatoryForFloor,
    bonusShieldEnabled,
    bonusIdealDaysForShield: clampInt(
      obj.bonusIdealDaysForShield ?? obj.bonus_ideal_days_for_shield,
      DEFAULT_STREAK_RULES.bonusIdealDaysForShield,
      2,
      30
    ),
    maxShields: clampInt(
      obj.maxShields ?? obj.max_shields,
      DEFAULT_STREAK_RULES.maxShields,
      1,
      10
    ),
    customRewardEnabled,
    customRewardTitle,
    customRewardTargetDays: clampInt(
      obj.customRewardTargetDays ?? obj.custom_reward_target_days,
      DEFAULT_STREAK_RULES.customRewardTargetDays,
      1,
      90
    ),
    customRewardRedeemedCount: clampInt(
      obj.customRewardRedeemedCount ?? obj.custom_reward_redeemed_count,
      0,
      0,
      9999
    ),
  };
}

export function normalizeAcademiaRule(raw: unknown): AcademiaModuleRule {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_ACADEMIA_RULE,
      weeklySchedule: DEFAULT_ACADEMIA_RULE.weeklySchedule.map((d) => ({
        dayOfWeek: d.dayOfWeek,
        sessions: d.sessions.map((s) => ({ ...s })),
      })),
    };
  }
  const obj = raw as Record<string, unknown>;
  const validSlots = new Set<AcademiaSessionSlot>(['manha', 'tarde', 'noite', 'livre']);
  const scheduleByDay = new Map<number, AcademiaPlannedSession[]>();
  for (let d = 0; d < 7; d += 1) {
    scheduleByDay.set(d, []);
  }

  if (Array.isArray(obj.weeklySchedule)) {
    for (const dayEntry of obj.weeklySchedule) {
      if (!dayEntry || typeof dayEntry !== 'object') continue;
      const de = dayEntry as Record<string, unknown>;
      const dow = clampInt(de.dayOfWeek, -1, 0, 6);
      if (dow < 0 || dow > 6) continue;
      const sessionsRaw = Array.isArray(de.sessions) ? de.sessions : [];
      const sessions: AcademiaPlannedSession[] = [];
      for (let i = 0; i < sessionsRaw.length && i < 4; i += 1) {
        const sr = sessionsRaw[i];
        if (!sr || typeof sr !== 'object') continue;
        const sObj = sr as Record<string, unknown>;
        const label =
          typeof sObj.label === 'string' && sObj.label.trim()
            ? sObj.label.trim().slice(0, 60)
            : `Treino ${i + 1}`;
        const split =
          typeof sObj.split === 'string' && sObj.split.trim()
            ? sObj.split.trim().slice(0, 40)
            : 'Full Body';
        const slot: AcademiaSessionSlot =
          typeof sObj.slot === 'string' && validSlots.has(sObj.slot as AcademiaSessionSlot)
            ? (sObj.slot as AcademiaSessionSlot)
            : 'livre';
        sessions.push({
          id:
            typeof sObj.id === 'string' && sObj.id.trim()
              ? sObj.id.trim().slice(0, 48)
              : `ses_${dow}_${i + 1}`,
          label,
          split,
          time: normalizeHhmm(sObj.time, slot === 'noite' ? '18:30' : slot === 'tarde' ? '14:00' : '07:00'),
          slot,
          obligation: normalizeObligation(sObj.obligation, 'mandatory'),
          points: clampInt(sObj.points, 2, 0, 10),
        });
      }
      scheduleByDay.set(dow, sessions);
    }
  } else {
    for (const d of DEFAULT_ACADEMIA_RULE.weeklySchedule) {
      scheduleByDay.set(
        d.dayOfWeek,
        d.sessions.map((s) => ({ ...s }))
      );
    }
  }

  return {
    creatineObligation: normalizeObligation(
      obj.creatineObligation,
      DEFAULT_ACADEMIA_RULE.creatineObligation
    ),
    creatineTime: normalizeHhmm(obj.creatineTime, DEFAULT_ACADEMIA_RULE.creatineTime),
    creatinePoints: clampInt(obj.creatinePoints, DEFAULT_ACADEMIA_RULE.creatinePoints, 0, 5),
    weeklySchedule: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      sessions: scheduleByDay.get(dayOfWeek) ?? [],
    })),
  };
}

export function normalizeAvencaRule(raw: unknown): AvencaModuleRule {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AVENCA_RULE };
  const obj = raw as Record<string, unknown>;
  return {
    manhaObligation: normalizeObligation(obj.manhaObligation, DEFAULT_AVENCA_RULE.manhaObligation),
    manhaTime: normalizeHhmm(obj.manhaTime, DEFAULT_AVENCA_RULE.manhaTime),
    manhaPoints: clampInt(obj.manhaPoints, DEFAULT_AVENCA_RULE.manhaPoints, 0, 10),
    noiteObligation: normalizeObligation(obj.noiteObligation, DEFAULT_AVENCA_RULE.noiteObligation),
    noiteTime: normalizeHhmm(obj.noiteTime, DEFAULT_AVENCA_RULE.noiteTime),
    noitePoints: clampInt(obj.noitePoints, DEFAULT_AVENCA_RULE.noitePoints, 0, 10),
    recoveryModeMinimumSteps: clampInt(
      obj.recoveryModeMinimumSteps,
      DEFAULT_AVENCA_RULE.recoveryModeMinimumSteps,
      1,
      10
    ),
  };
}

function normalizeDayTarget(raw: unknown, fallback: CompaneroDayTarget): CompaneroDayTarget {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    dailyKcalBase: clampInt(obj.dailyKcalBase, fallback.dailyKcalBase, 800, 6000),
    bonusKcalReserve: clampInt(obj.bonusKcalReserve, fallback.bonusKcalReserve, 0, 2000),
    proteinGTarget: clampInt(obj.proteinGTarget, fallback.proteinGTarget, 20, 400),
    waterMlTarget: clampInt(obj.waterMlTarget, fallback.waterMlTarget, 500, 8000),
  };
}

export function normalizeCompaneroRule(raw: unknown): CompaneroModuleRule {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_COMPANERO_RULE,
      dayTypeTargets: {
        default: { ...DEFAULT_COMPANERO_RULE.dayTypeTargets.default },
        double_training: { ...DEFAULT_COMPANERO_RULE.dayTypeTargets.double_training },
        weekend_rest: { ...DEFAULT_COMPANERO_RULE.dayTypeTargets.weekend_rest },
      },
    };
  }
  const obj = raw as Record<string, unknown>;
  const targetsObj =
    obj.dayTypeTargets && typeof obj.dayTypeTargets === 'object'
      ? (obj.dayTypeTargets as Record<string, unknown>)
      : {};
  return {
    waterObligation: normalizeObligation(obj.waterObligation, DEFAULT_COMPANERO_RULE.waterObligation),
    waterPoints: clampInt(obj.waterPoints, DEFAULT_COMPANERO_RULE.waterPoints, 0, 5),
    proteinObligation: normalizeObligation(
      obj.proteinObligation,
      DEFAULT_COMPANERO_RULE.proteinObligation
    ),
    proteinPoints: clampInt(obj.proteinPoints, DEFAULT_COMPANERO_RULE.proteinPoints, 0, 5),
    autoEnableBonusReserveOnWeekend:
      typeof obj.autoEnableBonusReserveOnWeekend === 'boolean'
        ? obj.autoEnableBonusReserveOnWeekend
        : DEFAULT_COMPANERO_RULE.autoEnableBonusReserveOnWeekend,
    dayTypeTargets: {
      default: normalizeDayTarget(
        targetsObj.default,
        DEFAULT_COMPANERO_RULE.dayTypeTargets.default
      ),
      double_training: normalizeDayTarget(
        targetsObj.double_training,
        DEFAULT_COMPANERO_RULE.dayTypeTargets.double_training
      ),
      weekend_rest: normalizeDayTarget(
        targetsObj.weekend_rest,
        DEFAULT_COMPANERO_RULE.dayTypeTargets.weekend_rest
      ),
    },
  };
}

export function normalizeLeituraRule(raw: unknown): LeituraModuleRule {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LEITURA_RULE };
  const obj = raw as Record<string, unknown>;
  return {
    mode: obj.mode === 'daily' || obj.mode === 'weekly' ? obj.mode : DEFAULT_LEITURA_RULE.mode,
    weeklySessionsTarget: clampInt(
      obj.weeklySessionsTarget,
      DEFAULT_LEITURA_RULE.weeklySessionsTarget,
      1,
      14
    ),
    weeklyPagesTarget: clampInt(
      obj.weeklyPagesTarget,
      DEFAULT_LEITURA_RULE.weeklyPagesTarget,
      1,
      2000
    ),
    dailyMinutesTarget: clampInt(
      obj.dailyMinutesTarget,
      DEFAULT_LEITURA_RULE.dailyMinutesTarget,
      5,
      240
    ),
    obligation: normalizeObligation(obj.obligation, DEFAULT_LEITURA_RULE.obligation),
    preferredTime: normalizeHhmm(obj.preferredTime, DEFAULT_LEITURA_RULE.preferredTime),
    points: clampInt(obj.points, DEFAULT_LEITURA_RULE.points, 0, 5),
  };
}

export function normalizeInaraRule(raw: unknown): InaraModuleRule {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_INARA_RULE };
  const obj = raw as Record<string, unknown>;
  const streakRole =
    obj.streakRole === 'bonus_only' ||
    obj.streakRole === 'mandatory_when_due' ||
    obj.streakRole === 'off'
      ? obj.streakRole
      : DEFAULT_INARA_RULE.streakRole;
  const visibleAreasOnHome = Array.isArray(obj.visibleAreasOnHome)
    ? Array.from(
        new Set(
          obj.visibleAreasOnHome
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim().toLowerCase())
        )
      ).slice(0, 10)
    : [];
  return {
    streakRole,
    pointsPerTask: clampInt(obj.pointsPerTask, DEFAULT_INARA_RULE.pointsPerTask, 0, 5),
    maxDailyPoints: clampInt(obj.maxDailyPoints, DEFAULT_INARA_RULE.maxDailyPoints, 0, 10),
    visibleAreasOnHome,
  };
}

export function normalizeAllModuleRules(
  rawMap: Partial<Record<RuleModuleKey, unknown>> | null | undefined
): AllModuleRules {
  const m = rawMap ?? {};
  return {
    academia: normalizeAcademiaRule(m.academia),
    avenca: normalizeAvencaRule(m.avenca),
    companero: normalizeCompaneroRule(m.companero),
    leitura: normalizeLeituraRule(m.leitura),
    inara: normalizeInaraRule(m.inara),
  };
}

export interface ResolvedCompaneroDayTargets {
  dayType: CompaneroDayType;
  dayTypeLabel: string;
  bonusReserveAutoActive: boolean;
  plannedWorkoutsToday: number;
  targets: CompaneroDayTarget;
}

export function resolveCompaneroDayTargets(input: {
  businessDate: string;
  academiaRule: AcademiaModuleRule;
  companeroRule: CompaneroModuleRule;
}): ResolvedCompaneroDayTargets {
  const dayOfWeek = getRuleWeekday(input.businessDate);
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const daySchedule = input.academiaRule.weeklySchedule.find((d) => d.dayOfWeek === dayOfWeek);
  const plannedWorkoutsToday = daySchedule?.sessions.length ?? 0;

  if (plannedWorkoutsToday >= 2) {
    return {
      dayType: 'double_training',
      dayTypeLabel: 'Dia de treino duplo',
      bonusReserveAutoActive: false,
      plannedWorkoutsToday,
      targets: { ...input.companeroRule.dayTypeTargets.double_training },
    };
  }

  if (isWeekend || plannedWorkoutsToday === 0) {
    return {
      dayType: 'weekend_rest',
      dayTypeLabel: isWeekend ? 'Fim de semana' : 'Dia de descanso',
      bonusReserveAutoActive: isWeekend && input.companeroRule.autoEnableBonusReserveOnWeekend,
      plannedWorkoutsToday,
      targets: { ...input.companeroRule.dayTypeTargets.weekend_rest },
    };
  }

  return {
    dayType: 'default',
    dayTypeLabel: 'Dia padrão',
    bonusReserveAutoActive: false,
    plannedWorkoutsToday,
    targets: { ...input.companeroRule.dayTypeTargets.default },
  };
}

export interface ExpectedDayItem {
  id: string;
  moduleKey: RuleModuleKey;
  actionKind:
    | 'creatina'
    | 'treino'
    | 'avenca_manha'
    | 'avenca_noite'
    | 'agua'
    | 'proteina'
    | 'leitura'
    | 'inara';
  title: string;
  subtitle: string;
  time: string;
  obligation: 'mandatory' | 'optional';
  points: number;
  done: boolean;
  href: string;
  sessionSlot?: AcademiaSessionSlot;
  splitLabel?: string;
}

export interface DayEvaluationInput {
  businessDate: string;
  streakRules: StreakRulesConfig;
  moduleRules: AllModuleRules;
  observations: {
    creatineDone: boolean;
    workouts: { splitLabel: string; sessionSlot: string }[];
    avencaManhaDone: boolean;
    avencaNoiteDone: boolean;
    totalWaterMl: number;
    totalProteinG: number;
    readingPagesToday: number;
    readingSessionsToday: number;
    readingSessionsThisWeek: number;
    readingPagesThisWeek: number;
    inaraDuePendingCount: number;
    inaraCompletedTodayCount: number;
  };
  includeInara?: boolean;
  timeOffProtected?: { title: string; kind: string } | null;
}

export interface DayEvaluationResult {
  businessDate: string;
  dayOfWeek: number;
  isRestDay: boolean;
  expectedItems: ExpectedDayItem[];
  mandatoryItems: ExpectedDayItem[];
  optionalItems: ExpectedDayItem[];
  mandatoryTotal: number;
  mandatoryDone: number;
  pointsEarned: number;
  floorPoints: number;
  idealPoints: number;
  status: DayStreakStatus;
  statusLabel: string;
  missingMandatoryForFloor: boolean;
  companeroDay: ResolvedCompaneroDayTargets;
  timeOffProtectionLabel?: string | null;
}

export function evaluateDayStatus(input: DayEvaluationInput): DayEvaluationResult {
  const { businessDate, streakRules, moduleRules, observations } = input;
  const dayOfWeek = getRuleWeekday(businessDate);
  const companeroDay = resolveCompaneroDayTargets({
    businessDate,
    academiaRule: moduleRules.academia,
    companeroRule: moduleRules.companero,
  });

  const expectedItems: ExpectedDayItem[] = [];

  // Academia: Creatina
  if (moduleRules.academia.creatineObligation !== 'off') {
    expectedItems.push({
      id: 'ac_creatina',
      moduleKey: 'academia',
      actionKind: 'creatina',
      title: 'Creatina',
      subtitle: 'Check-in rápido diário',
      time: moduleRules.academia.creatineTime,
      obligation: moduleRules.academia.creatineObligation,
      points: moduleRules.academia.creatinePoints,
      done: observations.creatineDone,
      href: '/academia',
    });
  }

  // Academia: multiple scheduled sessions for today
  const daySchedule = moduleRules.academia.weeklySchedule.find((d) => d.dayOfWeek === dayOfWeek);
  const plannedSessions = daySchedule?.sessions ?? [];
  const isRestDay = plannedSessions.length === 0;
  const usedWorkoutIndexes = new Set<number>();

  for (let i = 0; i < plannedSessions.length; i += 1) {
    const planned = plannedSessions[i];
    // Match workout first by slot, otherwise any unused workout logged today.
    let matchedIdx = observations.workouts.findIndex(
      (w, idx) => !usedWorkoutIndexes.has(idx) && w.sessionSlot === planned.slot
    );
    if (matchedIdx === -1) {
      matchedIdx = observations.workouts.findIndex((_, idx) => !usedWorkoutIndexes.has(idx));
    }
    const done = matchedIdx !== -1;
    if (done) usedWorkoutIndexes.add(matchedIdx);

    if (planned.obligation !== 'off') {
      expectedItems.push({
        id: `ac_ses_${planned.id}`,
        moduleKey: 'academia',
        actionKind: 'treino',
        title: planned.label,
        subtitle: planned.split,
        time: planned.time,
        obligation: planned.obligation,
        points: planned.points,
        done,
        href: '/academia',
        sessionSlot: planned.slot,
        splitLabel: planned.split,
      });
    }
  }

  // Avenca Manhã / Noite
  if (moduleRules.avenca.manhaObligation !== 'off') {
    expectedItems.push({
      id: 'av_manha',
      moduleKey: 'avenca',
      actionKind: 'avenca_manha',
      title: 'Avenca · Manhã',
      subtitle: 'Rotina matinal de pele',
      time: moduleRules.avenca.manhaTime,
      obligation: moduleRules.avenca.manhaObligation,
      points: moduleRules.avenca.manhaPoints,
      done: observations.avencaManhaDone,
      href: '/avenca',
    });
  }
  if (moduleRules.avenca.noiteObligation !== 'off') {
    expectedItems.push({
      id: 'av_noite',
      moduleKey: 'avenca',
      actionKind: 'avenca_noite',
      title: 'Avenca · Noite',
      subtitle: 'Rotina noturna de pele',
      time: moduleRules.avenca.noiteTime,
      obligation: moduleRules.avenca.noiteObligation,
      points: moduleRules.avenca.noitePoints,
      done: observations.avencaNoiteDone,
      href: '/avenca',
    });
  }

  // Compañero: Água e Proteína (targets dinâmicos por tipo de dia)
  if (moduleRules.companero.waterObligation !== 'off') {
    const targetWater = companeroDay.targets.waterMlTarget;
    expectedItems.push({
      id: 'cp_agua',
      moduleKey: 'companero',
      actionKind: 'agua',
      title: 'Hidratação',
      subtitle: `${observations.totalWaterMl}/${targetWater} ml`,
      time: '15:00',
      obligation: moduleRules.companero.waterObligation,
      points: moduleRules.companero.waterPoints,
      done: observations.totalWaterMl >= targetWater,
      href: '/companero',
    });
  }
  if (moduleRules.companero.proteinObligation !== 'off') {
    const targetProtein = companeroDay.targets.proteinGTarget;
    expectedItems.push({
      id: 'cp_proteina',
      moduleKey: 'companero',
      actionKind: 'proteina',
      title: 'Proteína',
      subtitle: `${Math.round(observations.totalProteinG)}/${targetProtein} g · ${companeroDay.dayTypeLabel}`,
      time: '20:00',
      obligation: moduleRules.companero.proteinObligation,
      points: moduleRules.companero.proteinPoints,
      done: observations.totalProteinG >= targetProtein,
      href: '/companero',
    });
  }

  // Leitura
  if (moduleRules.leitura.obligation !== 'off') {
    const isWeekly = moduleRules.leitura.mode === 'weekly';
    const done = isWeekly
      ? observations.readingSessionsToday > 0 ||
        observations.readingSessionsThisWeek >= moduleRules.leitura.weeklySessionsTarget
      : observations.readingSessionsToday > 0;
    const subtitle = isWeekly
      ? `Semana: ${observations.readingSessionsThisWeek}/${moduleRules.leitura.weeklySessionsTarget} sessões · ${observations.readingPagesThisWeek}/${moduleRules.leitura.weeklyPagesTarget} págs`
      : `Meta diária: ${moduleRules.leitura.dailyMinutesTarget} min`;
    expectedItems.push({
      id: 'rd_leitura',
      moduleKey: 'leitura',
      actionKind: 'leitura',
      title: 'Leitura',
      subtitle,
      time: moduleRules.leitura.preferredTime,
      obligation: moduleRules.leitura.obligation,
      points: moduleRules.leitura.points,
      done,
      href: '/leitura',
    });
  }

  // Inara
  if (input.includeInara !== false && moduleRules.inara.streakRole !== 'off') {
    const inaraObligation: 'mandatory' | 'optional' =
      moduleRules.inara.streakRole === 'mandatory_when_due' && observations.inaraDuePendingCount > 0
        ? 'mandatory'
        : 'optional';
    const inaraDone =
      observations.inaraCompletedTodayCount > 0 ||
      (moduleRules.inara.streakRole === 'mandatory_when_due' &&
        observations.inaraDuePendingCount === 0);
    const earnedInaraPts = Math.min(
      moduleRules.inara.maxDailyPoints,
      observations.inaraCompletedTodayCount * moduleRules.inara.pointsPerTask
    );
    expectedItems.push({
      id: 'in_casa',
      moduleKey: 'inara',
      actionKind: 'inara',
      title: 'Inara · Casa',
      subtitle:
        observations.inaraDuePendingCount > 0
          ? `${observations.inaraDuePendingCount} tarefa(s) para hoje`
          : observations.inaraCompletedTodayCount > 0
          ? `${observations.inaraCompletedTodayCount} concluída(s) hoje`
          : 'Casa em dia',
      time: '19:00',
      obligation: inaraObligation,
      points: Math.max(earnedInaraPts, moduleRules.inara.pointsPerTask),
      done: inaraDone,
      href: '/inara',
    });
  }

  expectedItems.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));

  const mandatoryItems = expectedItems.filter((item) => item.obligation === 'mandatory');
  const optionalItems = expectedItems.filter((item) => item.obligation === 'optional');

  const mandatoryTotal = mandatoryItems.length;
  const mandatoryDone = mandatoryItems.filter((item) => item.done).length;

  let pointsEarned = 0;
  for (const item of expectedItems) {
    if (item.actionKind === 'inara') {
      pointsEarned += Math.min(
        moduleRules.inara.maxDailyPoints,
        observations.inaraCompletedTodayCount * moduleRules.inara.pointsPerTask
      );
    } else if (item.done) {
      pointsEarned += item.points;
    }
  }

  // Extra unscheduled workouts still contribute 2 pts each? Keep bonus clean up to 1 extra.
  const unscheduledWorkouts = Math.max(0, observations.workouts.length - usedWorkoutIndexes.size);
  if (unscheduledWorkouts > 0) {
    pointsEarned += unscheduledWorkouts * 2;
  }

  const allMandatoryMet = mandatoryTotal === 0 || mandatoryDone >= mandatoryTotal;
  const missingMandatoryForFloor = streakRules.requireMandatoryForFloor && !allMandatoryMet;

  let status: DayStreakStatus = 'below_floor';
  let timeOffProtectionLabel: string | null = null;
  if (pointsEarned >= streakRules.idealPoints && !missingMandatoryForFloor) {
    status = 'ideal_met';
  } else if (pointsEarned >= streakRules.floorPoints && !missingMandatoryForFloor) {
    status = 'floor_met';
  } else if (input.timeOffProtected) {
    status = 'protected_time_off';
    timeOffProtectionLabel = `Protegido (${input.timeOffProtected.title})`;
  }

  const statusLabel =
    status === 'ideal_met'
      ? 'Dia Estrela'
      : status === 'floor_met'
      ? 'Ofensiva acesa'
      : status === 'protected_time_off'
      ? `Protegido (Férias/Folga)`
      : missingMandatoryForFloor && pointsEarned >= streakRules.floorPoints
      ? 'Faltam obrigatórios'
      : 'Abaixo do piso';

  return {
    businessDate,
    dayOfWeek,
    isRestDay,
    expectedItems,
    mandatoryItems,
    optionalItems,
    mandatoryTotal,
    mandatoryDone,
    pointsEarned,
    floorPoints: streakRules.floorPoints,
    idealPoints: streakRules.idealPoints,
    status,
    statusLabel,
    missingMandatoryForFloor,
    companeroDay,
    timeOffProtectionLabel,
  };
}

export interface BonusProgressResult {
  idealDaysTotal: number;
  earnedShields: number;
  availableShields: number;
  maxShields: number;
  idealDaysTowardNextShield: number;
  nextShieldTarget: number;
  bonusShieldEnabled: boolean;
  customRewardEnabled: boolean;
  customRewardTitle: string;
  customRewardTargetDays: number;
  customRewardRedeemedCount: number;
  customRewardAvailableDays: number;
  customRewardCanRedeem: boolean;
}

export function evaluateBonusProgress(input: {
  streakRules: StreakRulesConfig;
  idealDaysTotal: number;
  shieldsConsumed?: number;
}): BonusProgressResult {
  const { streakRules } = input;
  const idealDaysTotal = Math.max(0, Math.floor(input.idealDaysTotal));
  const consumed = Math.max(0, Math.floor(input.shieldsConsumed ?? 0));
  const step = Math.max(1, streakRules.bonusIdealDaysForShield);
  const earnedShields = streakRules.bonusShieldEnabled
    ? Math.floor(idealDaysTotal / step)
    : 0;
  const availableShields = Math.max(
    0,
    Math.min(streakRules.maxShields, earnedShields - consumed)
  );
  const idealDaysTowardNextShield =
    streakRules.bonusShieldEnabled && availableShields < streakRules.maxShields
      ? idealDaysTotal % step
      : streakRules.bonusShieldEnabled
      ? step
      : 0;

  const rewardTarget = Math.max(1, streakRules.customRewardTargetDays);
  const customRewardAvailableDays = Math.max(
    0,
    idealDaysTotal - streakRules.customRewardRedeemedCount * rewardTarget
  );
  const customRewardCanRedeem =
    streakRules.customRewardEnabled && customRewardAvailableDays >= rewardTarget;

  return {
    idealDaysTotal,
    earnedShields,
    availableShields,
    maxShields: streakRules.maxShields,
    idealDaysTowardNextShield,
    nextShieldTarget: step,
    bonusShieldEnabled: streakRules.bonusShieldEnabled,
    customRewardEnabled: streakRules.customRewardEnabled,
    customRewardTitle: streakRules.customRewardTitle,
    customRewardTargetDays: rewardTarget,
    customRewardRedeemedCount: streakRules.customRewardRedeemedCount,
    customRewardAvailableDays,
    customRewardCanRedeem,
  };
}

export interface NowBannerResult {
  mode: 'now_mandatory' | 'now_optional' | 'upcoming' | 'all_done' | 'unavailable';
  eyebrow: string;
  title: string;
  subtitle: string;
  item: ExpectedDayItem | null;
  nextLabel: string | null;
}

export function resolveNowBanner(input: {
  expectedItems: ExpectedDayItem[];
  currentHhmm: string;
  dayStatus: DayStreakStatus;
  availability?: {
    status: 'away' | 'sleeping' | 'working' | 'busy' | 'available';
    label: string;
    detail: string;
    untilHhmm: string | null;
  } | null;
}): NowBannerResult {
  const pending = input.expectedItems.filter((item) => !item.done);
  const avail = input.availability;

  if (avail && (avail.status === 'working' || avail.status === 'sleeping' || avail.status === 'away' || avail.status === 'busy')) {
    const nowMin = hhmmToMinutes(input.currentHhmm);
    const nextUpcoming = pending
      .map((item) => ({ item, diff: hhmmToMinutes(item.time) - nowMin }))
      .sort((a, b) => {
        const aFuture = a.diff >= 0 ? 0 : 1;
        const bFuture = b.diff >= 0 ? 0 : 1;
        if (aFuture !== bFuture) return aFuture - bFuture;
        return a.diff - b.diff;
      })[0]?.item ?? null;

    return {
      mode: 'unavailable',
      eyebrow:
        avail.status === 'sleeping'
          ? 'Horário de sono'
          : avail.status === 'working'
          ? 'Expediente em andamento'
          : avail.status === 'away'
          ? 'Período de ausência'
          : 'Compromisso ocupado',
      title: avail.label,
      subtitle: nextUpcoming
        ? `${avail.detail} · Próximo hábito: ${nextUpcoming.title} (${nextUpcoming.time})`
        : avail.detail,
      item: nextUpcoming,
      nextLabel: nextUpcoming ? `${nextUpcoming.time} — ${nextUpcoming.title}` : null,
    };
  }

  if (pending.length === 0) {
    return {
      mode: 'all_done',
      eyebrow: input.dayStatus === 'ideal_met' ? 'Dia Estrela fechado' : 'Dia em dia',
      title:
        input.dayStatus === 'ideal_met'
          ? 'Tudo concluído por hoje'
          : 'Agenda obrigatória e opcional concluída',
      subtitle: 'Descanse ou aproveite para revisar suas metas da semana.',
      item: null,
      nextLabel: null,
    };
  }

  const nowMin = hhmmToMinutes(input.currentHhmm);
  const withDiff = pending.map((item) => ({
    item,
    diff: hhmmToMinutes(item.time) - nowMin, // negative = already due/overdue
  }));

  // 1) Active window: mandatory item due between -180min and +60min
  const activeMandatory = withDiff
    .filter((w) => w.item.obligation === 'mandatory' && w.diff >= -180 && w.diff <= 60)
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0];

  // 2) Any overdue mandatory item
  const overdueMandatory = withDiff
    .filter((w) => w.item.obligation === 'mandatory' && w.diff < -180)
    .sort((a, b) => a.diff - b.diff)[0];

  // 3) Active optional item within [-120min, +60min]
  const activeOptional = withDiff
    .filter((w) => w.item.obligation === 'optional' && w.diff >= -120 && w.diff <= 60)
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0];

  // 4) Next upcoming mandatory or optional
  const upcomingMandatory = withDiff
    .filter((w) => w.item.obligation === 'mandatory' && w.diff > 60)
    .sort((a, b) => a.diff - b.diff)[0];

  const chosen =
    activeMandatory ??
    overdueMandatory ??
    activeOptional ??
    upcomingMandatory ??
    withDiff[0];

  const remainingOthers = pending.filter((p) => p.id !== chosen.item.id);
  const nextItem = remainingOthers[0] ?? null;
  const nextLabel = nextItem ? `${nextItem.time} — ${nextItem.title}` : null;

  const isMandatory = chosen.item.obligation === 'mandatory';
  const mode: NowBannerResult['mode'] = activeMandatory || overdueMandatory
    ? 'now_mandatory'
    : activeOptional
    ? 'now_optional'
    : 'upcoming';

  const eyebrow =
    mode === 'now_mandatory'
      ? `Agora · ${chosen.item.time}`
      : mode === 'now_optional'
      ? `Sugestão · ${chosen.item.time}`
      : `Próximo · ${chosen.item.time}`;

  return {
    mode,
    eyebrow,
    title: chosen.item.title,
    subtitle: `${chosen.item.subtitle} · ${isMandatory ? 'Obrigatório' : 'Opcional'} (+${chosen.item.points} pt${chosen.item.points === 1 ? '' : 's'})`,
    item: chosen.item,
    nextLabel,
  };
}
