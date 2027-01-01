import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { resolveUserSettings } from '@/core/settings/cascade';
import {
  DEFAULT_NUTRITION_TARGETS,
  type NutritionLogCountable,
  type NutritionTargets,
} from '@/core/sprint2/companero';
import { evaluateProgressFromEvents } from '@/core/sprint2/progress';
import type { D1Goal, GoalModuleKey, GoalPeriodType, GoalStatus } from '@/core/sprint2/types';
import {
  detectAvencaShift,
  getLogicalWeekday,
  parseDaysOfWeek,
  type AvencaShift,
} from '@/core/sprint4/avenca';
import { DEFAULT_DAILY_FLOOR, DEFAULT_DAILY_FULL_GOAL } from '@/core/streak';
import { addLogicalDays, getLogicalDate } from '@/core/time';
import type { HabitEvent, ModuleId } from '@/core/types';

export const dynamic = 'force-dynamic';

interface HabitEventRow {
  id: string;
  user_id: string;
  module_id: string;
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
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const logicalToday =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());
  const sinceDate = addLogicalDays(logicalToday, -180);
  const weekStart = addLogicalDays(logicalToday, -6);

  const [
    settingsResolved,
    eventRows,
    goalRows,
    creatineRow,
    todayWorkoutsRes,
    weeklyWorkoutsRow,
    activeBookRow,
    todayReadingRow,
    targetsRow,
    todayNutritionRes,
  ] = await Promise.all([
    resolveUserSettings(db, user.id),
    db
      .prepare(
        `SELECT id, user_id, module_id, logical_date, points, payload_json, created_at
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
        `SELECT split_label FROM gym_workouts
          WHERE user_id = ? AND business_date = ? AND deleted_at IS NULL
          ORDER BY created_at DESC`
      )
      .bind(user.id, logicalToday)
      .all<{ split_label: string }>(),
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
  ]);

  const rawFloor = Number(settingsResolved.values['streak.daily_floor']);
  const rawFull = Number(settingsResolved.values['streak.daily_full_goal']);
  const dailyFloor = Number.isFinite(rawFloor) && rawFloor >= 1 ? Math.round(rawFloor) : DEFAULT_DAILY_FLOOR;
  const dailyFullGoal =
    Number.isFinite(rawFull) && rawFull >= dailyFloor
      ? Math.round(rawFull)
      : Math.max(dailyFloor, DEFAULT_DAILY_FULL_GOAL);

  const enabledMapRaw = settingsResolved.values['modules.enabled_map'];
  const enabledModules =
    enabledMapRaw && typeof enabledMapRaw === 'object'
      ? (enabledMapRaw as Partial<Record<ModuleId, boolean>>)
      : undefined;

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

  const evaluation = evaluateProgressFromEvents({
    events,
    dailyFloor,
    dailyFullGoal,
    logicalToday,
    enabledModules,
  });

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

  if (user.inHousehold || user.role === 'admin') {
    const inaraRows = await db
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
      }>();
    const list = inaraRows.results ?? [];
    const overdueCount = list.filter((t) => t.due_date && t.due_date < logicalToday).length;
    const todayTasks = list
      .filter((t) => t.due_date && t.due_date <= logicalToday)
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        title: t.title,
        area: t.area,
        dueDate: t.due_date,
        priority: t.priority,
      }));
    inaraSummary = {
      pendingCount: list.length,
      overdueCount,
      todayTasks,
    };
  }

  const todayWeekday = getLogicalWeekday(logicalToday);
  const currentAvencaShift = detectAvencaShift(new Date());

  const [avencaStepsRes, avencaTodayLogsRes] = await Promise.all([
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
  ]);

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

  return NextResponse.json({
    ok: true,
    logicalToday,
    streak: evaluation.snapshot,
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
        dailyKcalBase: targets.dailyKcalBase,
        bonusKcalReserve: targets.bonusKcalReserve,
        totalProteinG: Math.round(totalProteinG * 10) / 10,
        proteinGTarget: targets.proteinGTarget,
        totalWaterMl,
        waterMlTarget: targets.waterMlTarget,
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
  });
}
