import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserRules } from '@/core/db/rulesService';
import {
  evaluateBonusProgress,
  evaluateDayStatus,
  getRuleWeekday,
} from '@/core/rules/moduleRules';
import {
  DEFAULT_NUTRITION_TARGETS,
  type MealSlotKey,
  type NutritionLogCountable,
  type NutritionTargets,
} from '@/core/sprint2/companero';
import { evaluateProgressFromEvents } from '@/core/sprint2/progress';
import type {
  AgendaPreviewItem,
  D1Goal,
  D1NutritionPreset,
  GoalModuleKey,
  GoalPeriodType,
  GoalStatus,
} from '@/core/sprint2/types';
import {
  detectAvencaShift,
  getLogicalWeekday,
  parseDaysOfWeek,
  type AvencaShift,
} from '@/core/sprint4/avenca';
import {
  evaluateUserAvailability,
  isDateProtectedByTimeOff,
} from '@/core/calendar/availabilityEngine';
import { isModuleAllowedForUser } from '@/core/auth/policies';
import {
  buildProtectedDateList,
  loadUserAvailabilityBundle,
} from '@/core/db/calendarService';
import {
  mapFinanceRecurringBill,
  mapFinanceTransaction,
  type FinanceRecurringBillRow,
  type FinanceTransactionRow,
} from '@/core/db/financesService';
import { loadUserAllowedModules } from '@/core/db/policiesService';
import { formatBRL, getUpcomingDueBills } from '@/core/finances/money';
import { addLogicalDays, getLogicalDate } from '@/core/time';
import { formatSaoPauloHhmm } from '@/core/timeWindows';
import type { HabitEvent, ModuleId } from '@/core/types';

export const dynamic = 'force-dynamic';

interface HabitEventRow {
  id: string;
  user_id: string;
  module_id: string;
  action_type: string;
  logical_date: string;
  points: number;
  payload_json: string;
  created_at: string;
}

interface GoalRow {
  id: string;
  user_id: string;
  module_key: GoalModuleKey;
  title: string;
  target_value: number;
  current_value: number;
  unit: string;
  period_type: GoalPeriodType;
  deadline_date: string | null;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
}

interface PresetRow {
  id: string;
  title: string;
  meal_slot: MealSlotKey;
  kcal: number;
  protein_g: number;
  use_count: number;
  created_at: string;
  updated_at: string;
}

function mapGoal(row: GoalRow): D1Goal {
  return {
    id: row.id,
    userId: row.user_id,
    moduleKey: row.module_key,
    title: row.title,
    targetValue: Number(row.target_value),
    currentValue: Number(row.current_value),
    unit: row.unit,
    periodType: row.period_type,
    deadlineDate: row.deadline_date,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const logicalToday =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());
  const logicalTomorrow = addLogicalDays(logicalToday, 1);
  const sinceDate = addLogicalDays(logicalToday, -180);
  const weekStart = addLogicalDays(logicalToday, -6);
  const canUseHousehold = user.inHousehold;

  const [
    rulesLoaded,
    eventRows,
    goalRows,
    creatineRow,
    todayWorkoutsRes,
    weeklyWorkoutsRow,
    activeBookRow,
    todayReadingRow,
    weekReadingRow,
    targetsRow,
    todayNutritionRes,
    presetsRes,
    avencaStepsRes,
    avencaTodayLogsRes,
    calPreviewRes,
  ] = await Promise.all([
    loadUserRules(db, user.id),
    db
      .prepare(
        `SELECT id, user_id, module_id, action_type, logical_date, points, payload_json, created_at
           FROM habit_events
          WHERE (user_id = ? OR scope = 'household')
            AND deleted_at IS NULL
            AND logical_date >= ?
          ORDER BY logical_date ASC, created_at ASC`
      )
      .bind(user.id, sinceDate)
      .all<HabitEventRow>(),
    db
      .prepare(
        `SELECT * FROM goals
          WHERE user_id = ? AND status = 'active'
          ORDER BY updated_at DESC
          LIMIT 6`
      )
      .bind(user.id)
      .all<GoalRow>(),
    db
      .prepare(
        `SELECT id FROM habit_events
          WHERE user_id = ?
            AND module_id = 'academia'
            AND action_type = 'creatina'
            AND logical_date = ?
            AND deleted_at IS NULL
          LIMIT 1`
      )
      .bind(user.id, logicalToday)
      .first<{ id: string }>(),
    db
      .prepare(
        `SELECT split_label, session_slot FROM gym_workouts
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL
          ORDER BY created_at DESC`
      )
      .bind(user.id, logicalToday)
      .all<{ split_label: string; session_slot: string }>(),
    db
      .prepare(
        `SELECT COUNT(*) as total FROM gym_workouts
          WHERE user_id = ? AND business_date >= ? AND business_date <= ? AND deleted_at IS NULL`
      )
      .bind(user.id, weekStart, logicalToday)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT id, title, current_page, total_pages FROM books
          WHERE user_id = ? AND status = 'reading'
          ORDER BY updated_at DESC
          LIMIT 1`
      )
      .bind(user.id)
      .first<{ id: string; title: string; current_page: number; total_pages: number | null }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(pages_read), 0) as pages, COUNT(*) as sessions
           FROM reading_sessions
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL`
      )
      .bind(user.id, logicalToday)
      .first<{ pages: number; sessions: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(pages_read), 0) as pages, COUNT(*) as sessions
           FROM reading_sessions
          WHERE user_id = ? AND business_date >= ? AND business_date <= ? AND deleted_at IS NULL`
      )
      .bind(user.id, weekStart, logicalToday)
      .first<{ pages: number; sessions: number }>(),
    db
      .prepare(
        `SELECT daily_kcal_base, bonus_kcal_reserve, protein_g_target, water_ml_target
           FROM nutrition_targets
          WHERE user_id = ?`
      )
      .bind(user.id)
      .first<{
        daily_kcal_base: number;
        bonus_kcal_reserve: number;
        protein_g_target: number;
        water_ml_target: number;
      }>(),
    db
      .prepare(
        `SELECT log_type, kcal, protein_g, water_ml
           FROM nutrition_logs
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL`
      )
      .bind(user.id, logicalToday)
      .all<{ log_type: 'meal' | 'water'; kcal: number; protein_g: number; water_ml: number }>(),
    db
      .prepare(
        `SELECT id, title, meal_slot, kcal, protein_g, use_count, created_at, updated_at
           FROM nutrition_presets
          WHERE user_id = ?
          ORDER BY use_count DESC, updated_at DESC
          LIMIT 6`
      )
      .bind(user.id)
      .all<PresetRow>(),
    db
      .prepare(
        `SELECT s.shift, s.days_of_week_json
           FROM avenca_routine_steps s
           INNER JOIN avenca_products p ON p.id = s.product_id AND p.user_id = s.user_id
          WHERE s.user_id = ? AND s.is_active = 1 AND p.status != 'archived'`
      )
      .bind(user.id)
      .all<{ shift: AvencaShift; days_of_week_json: string }>(),
    db
      .prepare(
        `SELECT id, shift FROM avenca_logs
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL`
      )
      .bind(user.id, logicalToday)
      .all<{ id: string; shift: AvencaShift }>(),
    db
      .prepare(
        `SELECT id, title, event_date, start_time, category
           FROM calendar_events
          WHERE (user_id = ? OR (? = 1 AND is_household = 1))
            AND deleted_at IS NULL
            AND event_date IN (?, ?)
          ORDER BY event_date ASC, start_time ASC`
      )
      .bind(user.id, canUseHousehold ? 1 : 0, logicalToday, logicalTomorrow)
      .all<{ id: string; title: string; event_date: string; start_time: string | null; category: string }>(),
  ]);

  const { streakRules, moduleRules } = rulesLoaded;
  const dailyFloor = streakRules.floorPoints;
  const dailyFullGoal = streakRules.idealPoints;

  const events: HabitEvent[] = (eventRows.results ?? []).map((row) => {
    let label = row.module_id;
    try {
      const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
      if (typeof parsed?.label === 'string' && parsed.label.trim()) {
        label = parsed.label.trim();
      }
    } catch {
      // ignore invalid json
    }
    return {
      id: row.id,
      userId: row.user_id,
      moduleId: row.module_id as ModuleId,
      logicalDate: row.logical_date,
      points: Number(row.points ?? 0),
      label,
      createdAt: row.created_at,
    };
  });

  const availabilityBundle = await loadUserAvailabilityBundle(db, user.id, sinceDate, logicalToday);
  const protectedDates = buildProtectedDateList(
    availabilityBundle.timeOff,
    sinceDate,
    logicalToday
  );
  const todayTimeOff = isDateProtectedByTimeOff(logicalToday, availabilityBundle.timeOff);
  const currentAvailability = evaluateUserAvailability({
    nowDate: logicalToday,
    nowHhmm: formatSaoPauloHhmm(new Date()),
    schedules: availabilityBundle.schedules,
    timeOff: availabilityBundle.timeOff,
    busyEvents: availabilityBundle.busyEvents,
  });

  const evaluation = evaluateProgressFromEvents({
    events,
    dailyFloor,
    dailyFullGoal,
    logicalToday,
    protectedDates,
  });

  // Compute total Dias Estrela from history for bonus shield & reward progress.
  const pointsByDate = new Map<string, number>();
  for (const ev of events) {
    pointsByDate.set(ev.logicalDate, (pointsByDate.get(ev.logicalDate) ?? 0) + ev.points);
  }
  let idealDaysTotal = 0;
  for (const pts of pointsByDate.values()) {
    if (pts >= streakRules.idealPoints) idealDaysTotal += 1;
  }

  const targets: NutritionTargets = targetsRow
    ? {
        dailyKcalBase: Number(targetsRow.daily_kcal_base),
        bonusKcalReserve: Number(targetsRow.bonus_kcal_reserve),
        proteinGTarget: Number(targetsRow.protein_g_target),
        waterMlTarget: Number(targetsRow.water_ml_target),
      }
    : DEFAULT_NUTRITION_TARGETS;

  const nutritionLogs: NutritionLogCountable[] = (todayNutritionRes.results ?? []).map((r) => ({
    logType: r.log_type,
    kcal: Number(r.kcal ?? 0),
    proteinG: Number(r.protein_g ?? 0),
    waterMl: Number(r.water_ml ?? 0),
  }));

  let totalKcal = 0;
  let totalProteinG = 0;
  let totalWaterMl = 0;
  let mealsCount = 0;
  for (const log of nutritionLogs) {
    if (log.logType === 'meal') {
      mealsCount += 1;
      totalKcal += Math.max(0, Math.round(log.kcal));
      totalProteinG += Math.max(0, log.proteinG);
    } else {
      totalWaterMl += Math.max(0, Math.round(log.waterMl));
    }
  }

  const todayWorkouts = todayWorkoutsRes.results ?? [];

  let inaraSummary:
    | {
        pendingCount: number;
        overdueCount: number;
        todayTasks: {
          id: string;
          title: string;
          area: string;
          dueDate: string | null;
          priority: 'low' | 'normal' | 'high';
        }[];
      }
    | undefined;
  let inaraTomorrowTasks: { id: string; title: string; area: string }[] = [];
  let inaraCompletedTodayCount = 0;

  if (canUseHousehold) {
    const [inaraRows, inaraDoneRow] = await Promise.all([
      db
        .prepare(
          `SELECT id, title, area, due_date, priority
             FROM inara_tasks
            WHERE deleted_at IS NULL AND status != 'done'
            ORDER BY
              CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
              due_date ASC,
              CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END
            LIMIT 50`
        )
        .all<{
          id: string;
          title: string;
          area: string;
          due_date: string | null;
          priority: 'low' | 'normal' | 'high';
        }>(),
      db
        .prepare(
          `SELECT COUNT(*) AS total FROM habit_events
            WHERE user_id = ? AND module_id = 'inara' AND logical_date = ? AND deleted_at IS NULL`
        )
        .bind(user.id, logicalToday)
        .first<{ total: number }>(),
    ]);

    inaraCompletedTodayCount = Number(inaraDoneRow?.total ?? 0);
    const visibleAreas = moduleRules.inara.visibleAreasOnHome;
    const allPending = inaraRows.results ?? [];
    const filteredForHome =
      visibleAreas.length > 0
        ? allPending.filter((t) => visibleAreas.includes(t.area.toLowerCase()))
        : allPending;
    const overdueCount = allPending.filter((t) => t.due_date && t.due_date < logicalToday).length;
    const todayTasks = filteredForHome
      .filter((t) => t.due_date && t.due_date <= logicalToday)
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        title: t.title,
        area: t.area,
        dueDate: t.due_date,
        priority: t.priority,
      }));
    inaraTomorrowTasks = filteredForHome
      .filter((t) => t.due_date === logicalTomorrow)
      .slice(0, 4)
      .map((t) => ({ id: t.id, title: t.title, area: t.area }));
    inaraSummary = {
      pendingCount: allPending.length,
      overdueCount,
      todayTasks,
    };
  }

  const todayWeekday = getLogicalWeekday(logicalToday);
  const currentAvencaShift = detectAvencaShift(new Date());
  let manhaStepsTotal = 0;
  let noiteStepsTotal = 0;
  for (const st of avencaStepsRes.results ?? []) {
    if (parseDaysOfWeek(st.days_of_week_json).includes(todayWeekday)) {
      if (st.shift === 'manha') manhaStepsTotal += 1;
      else noiteStepsTotal += 1;
    }
  }
  const manhaLog = (avencaTodayLogsRes.results ?? []).find((l) => l.shift === 'manha') ?? null;
  const noiteLog = (avencaTodayLogsRes.results ?? []).find((l) => l.shift === 'noite') ?? null;

  const dayEvaluation = evaluateDayStatus({
    businessDate: logicalToday,
    streakRules,
    moduleRules,
    includeInara: canUseHousehold,
    observations: {
      creatineDone: Boolean(creatineRow?.id),
      workouts: todayWorkouts.map((w) => ({
        splitLabel: w.split_label,
        sessionSlot: w.session_slot,
      })),
      avencaManhaDone: Boolean(manhaLog),
      avencaNoiteDone: Boolean(noiteLog),
      totalWaterMl,
      totalProteinG,
      readingPagesToday: Number(todayReadingRow?.pages ?? 0),
      readingSessionsToday: Number(todayReadingRow?.sessions ?? 0),
      readingSessionsThisWeek: Number(weekReadingRow?.sessions ?? 0),
      readingPagesThisWeek: Number(weekReadingRow?.pages ?? 0),
      inaraDuePendingCount: inaraSummary?.todayTasks.length ?? 0,
      inaraCompletedTodayCount,
    },
  });

  const bonusProgress = evaluateBonusProgress({
    streakRules,
    idealDaysTotal,
    shieldsConsumed: 0,
  });

  const quickRailPresets: D1NutritionPreset[] = (presetsRes.results ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    mealSlot: row.meal_slot,
    kcal: Number(row.kcal ?? 0),
    proteinG: Number(row.protein_g ?? 0),
    useCount: Number(row.use_count ?? 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const agendaToday: AgendaPreviewItem[] = [];
  const agendaTomorrow: AgendaPreviewItem[] = [];

  for (const ev of calPreviewRes.results ?? []) {
    const item: AgendaPreviewItem = {
      id: `cal_${ev.id}`,
      title: ev.title,
      meta: ev.start_time ? `${ev.start_time} · ${ev.category}` : ev.category,
      href: '/calendario',
      tone: ev.category === 'casa' ? 'ochre' : 'primary',
    };
    if (ev.event_date === logicalToday) agendaToday.push(item);
    else agendaTomorrow.push(item);
  }

  for (const t of inaraSummary?.todayTasks.slice(0, 3) ?? []) {
    agendaToday.push({
      id: `in_${t.id}`,
      title: t.title,
      meta: `Inara · ${t.area}`,
      href: '/inara',
      tone: t.dueDate && t.dueDate < logicalToday ? 'red' : 'ochre',
    });
  }
  for (const t of inaraTomorrowTasks.slice(0, 3)) {
    agendaTomorrow.push({
      id: `in_tm_${t.id}`,
      title: t.title,
      meta: `Inara · ${t.area}`,
      href: '/inara',
      tone: 'ochre',
    });
  }

  const tomorrowDow = getRuleWeekday(logicalTomorrow);
  const tomorrowWorkouts =
    moduleRules.academia.weeklySchedule.find((d) => d.dayOfWeek === tomorrowDow)?.sessions ?? [];
  for (const s of tomorrowWorkouts) {
    agendaTomorrow.push({
      id: `tm_wk_${s.id}`,
      title: s.label,
      meta: `${s.time} · ${s.split}`,
      href: '/academia',
      tone: 'green',
    });
  }

  const allowedModules = await loadUserAllowedModules(db, user.id);
  let upcomingFinanceBills: {
    billId: string;
    title: string;
    dueDate: string;
    amountCents: number;
    daysUntilDue: number;
  }[] = [];

  if (isModuleAllowedForUser(allowedModules, 'financas')) {
    const [billsRes, paidTxRes] = await Promise.all([
      db
        .prepare(
          `SELECT * FROM finance_recurring_bills
            WHERE user_id = ? AND is_active = 1 AND tx_type = 'expense'`
        )
        .bind(user.id)
        .all<FinanceRecurringBillRow>()
        .catch(() => ({ results: [] as FinanceRecurringBillRow[] })),
      db
        .prepare(
          `SELECT * FROM finance_transactions
            WHERE user_id = ? AND deleted_at IS NULL
              AND recurring_bill_id IS NOT NULL
              AND status = 'paid'
              AND tx_date >= ?`
        )
        .bind(user.id, `${logicalToday.slice(0, 7)}-01`)
        .all<FinanceTransactionRow>()
        .catch(() => ({ results: [] as FinanceTransactionRow[] })),
    ]);

    const dueSoon = getUpcomingDueBills(
      (billsRes.results ?? []).map(mapFinanceRecurringBill),
      (paidTxRes.results ?? []).map(mapFinanceTransaction),
      logicalToday,
      3
    );

    upcomingFinanceBills = dueSoon.map((b) => ({
      billId: b.billId,
      title: b.title,
      dueDate: b.dueDate,
      amountCents: b.amountCents,
      daysUntilDue: b.daysUntilDue,
    }));

    for (const b of dueSoon.slice(0, 2)) {
      const meta = `${formatBRL(b.amountCents)} · ${
        b.daysUntilDue === 0 ? 'Vence hoje' : `Vence em ${b.daysUntilDue}d`
      }`;
      const previewItem: AgendaPreviewItem = {
        id: `fin_${b.billId}`,
        title: `Conta: ${b.title}`,
        meta,
        href: '/financas',
        tone: b.daysUntilDue === 0 ? 'red' : 'ochre',
      };
      if (b.daysUntilDue === 0) agendaToday.push(previewItem);
      else if (b.daysUntilDue === 1) agendaTomorrow.push(previewItem);
    }
  }

  return NextResponse.json({
    ok: true,
    logicalToday,
    streak: {
      ...evaluation.snapshot,
      shields: Math.max(evaluation.snapshot.shields, bonusProgress.availableShields),
      maxShields: streakRules.maxShields,
    },
    days7: evaluation.days7,
    days30: evaluation.days30,
    firstEventDate: evaluation.firstEventDate,
    weeklySummary: evaluation.weeklySummary,
    moduleTotals7d: evaluation.moduleTotals7d,
    activeGoals: (goalRows.results ?? []).map(mapGoal),
    todayModulesSummary: {
      academia: {
        creatineDone: Boolean(creatineRow?.id),
        creatineEventId: creatineRow?.id ?? null,
        workoutsCount: todayWorkouts.length,
        latestSplit: todayWorkouts[0]?.split_label ?? null,
        weeklyCount: Number(weeklyWorkoutsRow?.total ?? 0),
      },
      leitura: {
        activeBookId: activeBookRow?.id ?? null,
        activeBookTitle: activeBookRow?.title ?? null,
        activeBookCurrentPage: Number(activeBookRow?.current_page ?? 0),
        activeBookTotalPages:
          activeBookRow?.total_pages !== null && activeBookRow?.total_pages !== undefined
            ? Number(activeBookRow.total_pages)
            : null,
        pagesToday: Number(todayReadingRow?.pages ?? 0),
        sessionsToday: Number(todayReadingRow?.sessions ?? 0),
      },
      companero: {
        totalKcal,
        dailyKcalBase: dayEvaluation.companeroDay.targets.dailyKcalBase ?? targets.dailyKcalBase,
        bonusKcalReserve:
          dayEvaluation.companeroDay.targets.bonusKcalReserve ?? targets.bonusKcalReserve,
        totalProteinG: Math.round(totalProteinG * 10) / 10,
        proteinGTarget: dayEvaluation.companeroDay.targets.proteinGTarget ?? targets.proteinGTarget,
        totalWaterMl,
        waterMlTarget: dayEvaluation.companeroDay.targets.waterMlTarget ?? targets.waterMlTarget,
        mealsCount,
      },
      avenca: {
        currentShift: currentAvencaShift,
        manhaDone: Boolean(manhaLog),
        noiteDone: Boolean(noiteLog),
        manhaLogId: manhaLog?.id ?? null,
        noiteLogId: noiteLog?.id ?? null,
        manhaStepsTotal,
        noiteStepsTotal,
      },
      inara: inaraSummary,
    },
    streakRules,
    moduleRules,
    dayEvaluation,
    bonusProgress,
    quickRailPresets,
    currentAvailability,
    todayTimeOff,
    agendaPreview: {
      today: agendaToday.slice(0, 6),
      tomorrow: agendaTomorrow.slice(0, 6),
    },
    upcomingFinanceBills,
  });
}
