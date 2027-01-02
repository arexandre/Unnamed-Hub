import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserRules } from '@/core/db/rulesService';
import {
  aggregateCalendarItems,
  getMonthRange,
  type CalendarCategoryKey,
} from '@/core/sprint3/calendar';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

interface CalEventRow {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  category: CalendarCategoryKey;
  notes: string;
  is_household: number;
}

interface InaraTaskRow {
  id: string;
  title: string;
  area: string;
  status: string;
  due_date: string | null;
}

interface WorkoutRow {
  id: string;
  business_date: string;
  split_label: string;
  session_slot: string;
  duration_min: number | null;
}

interface ReadingRow {
  id: string;
  business_date: string;
  book_title: string | null;
  pages_read: number;
  minutes: number | null;
}

interface GoalRow {
  id: string;
  title: string;
  module_key: string;
  deadline_date: string | null;
  status: string;
  current_value: number;
  target_value: number;
  unit: string;
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const logicalToday = getLogicalDate(new Date());
  const url = new URL(request.url);
  const monthParam = url.searchParams.get('month');
  const monthYm =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : logicalToday.slice(0, 7);
  const { start, end } = getMonthRange(monthYm);
  const canSeeHousehold = user.inHousehold || user.role === 'admin';

  const [calEventsRes, inaraTasksRes, workoutsRes, readingsRes, avencaLogsRes, goalsRes] = await Promise.all([
    canSeeHousehold
      ? db
          .prepare(
            `SELECT id, title, event_date, start_time, category, notes, is_household
               FROM calendar_events
              WHERE (user_id = ? OR is_household = 1)
                AND deleted_at IS NULL
                AND event_date >= ? AND event_date <= ?
              ORDER BY event_date ASC, start_time ASC`
          )
          .bind(user.id, start, end)
          .all<CalEventRow>()
      : db
          .prepare(
            `SELECT id, title, event_date, start_time, category, notes, is_household
               FROM calendar_events
              WHERE user_id = ?
                AND deleted_at IS NULL
                AND event_date >= ? AND event_date <= ?
              ORDER BY event_date ASC, start_time ASC`
          )
          .bind(user.id, start, end)
          .all<CalEventRow>(),
    canSeeHousehold
      ? db
          .prepare(
            `SELECT id, title, area, status, due_date
               FROM inara_tasks
              WHERE deleted_at IS NULL
                AND due_date >= ? AND due_date <= ?
              ORDER BY due_date ASC`
          )
          .bind(start, end)
          .all<InaraTaskRow>()
      : Promise.resolve({ results: [] as InaraTaskRow[], success: true }),
    db
      .prepare(
        `SELECT id, business_date, split_label, session_slot, duration_min
           FROM gym_workouts
          WHERE user_id = ? AND deleted_at IS NULL
            AND business_date >= ? AND business_date <= ?
          ORDER BY business_date ASC`
      )
      .bind(user.id, start, end)
      .all<WorkoutRow>(),
    db
      .prepare(
        `SELECT rs.id, rs.business_date, b.title AS book_title, rs.pages_read, rs.minutes
           FROM reading_sessions rs
           LEFT JOIN books b ON b.id = rs.book_id
          WHERE rs.user_id = ? AND rs.deleted_at IS NULL
            AND rs.business_date >= ? AND rs.business_date <= ?
          ORDER BY rs.business_date ASC`
      )
      .bind(user.id, start, end)
      .all<ReadingRow>(),
    db
      .prepare(
        `SELECT id, business_date, shift, completed_step_ids_json
           FROM avenca_logs
          WHERE user_id = ? AND deleted_at IS NULL
            AND business_date >= ? AND business_date <= ?
          ORDER BY business_date ASC`
      )
      .bind(user.id, start, end)
      .all<{
        id: string;
        business_date: string;
        shift: 'manha' | 'noite';
        completed_step_ids_json: string;
      }>(),
    db
      .prepare(
        `SELECT id, title, module_key, deadline_date, status, current_value, target_value, unit
           FROM goals
          WHERE user_id = ? AND status != 'archived'
            AND deadline_date >= ? AND deadline_date <= ?
          ORDER BY deadline_date ASC`
      )
      .bind(user.id, start, end)
      .all<GoalRow>(),
  ]);

  const items = aggregateCalendarItems({
    monthYm,
    calendarEvents: (calEventsRes.results ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      eventDate: r.event_date,
      startTime: r.start_time,
      category: r.category,
      notes: r.notes ?? '',
      isHousehold: r.is_household === 1,
    })),
    inaraTasks: (inaraTasksRes.results ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      area: r.area,
      status: r.status,
      dueDate: r.due_date,
    })),
    workouts: (workoutsRes.results ?? []).map((r) => ({
      id: r.id,
      businessDate: r.business_date,
      splitLabel: r.split_label,
      sessionSlot: r.session_slot,
      durationMin: r.duration_min !== null ? Number(r.duration_min) : null,
    })),
    readingSessions: (readingsRes.results ?? []).map((r) => ({
      id: r.id,
      businessDate: r.business_date,
      bookTitle: r.book_title ?? 'Leitura',
      pagesRead: Number(r.pages_read ?? 0),
      minutes: r.minutes !== null ? Number(r.minutes) : null,
    })),
    avencaLogs: (avencaLogsRes.results ?? []).map((r) => {
      let completedCount = 0;
      try {
        const parsed = JSON.parse(r.completed_step_ids_json);
        if (Array.isArray(parsed)) completedCount = parsed.length;
      } catch {
        completedCount = 0;
      }
      return {
        id: r.id,
        businessDate: r.business_date,
        shift: r.shift,
        completedCount,
      };
    }),
    goals: (goalsRes.results ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      moduleKey: r.module_key,
      deadlineDate: r.deadline_date,
      status: r.status,
      currentValue: Number(r.current_value ?? 0),
      targetValue: Number(r.target_value ?? 1),
      unit: r.unit,
    })),
  });

  const [rulesLoaded, monthPointsRes] = await Promise.all([
    loadUserRules(db, user.id),
    db
      .prepare(
        `SELECT logical_date, SUM(points) AS day_pts
           FROM habit_events
          WHERE (user_id = ? OR scope = 'household')
            AND deleted_at IS NULL
            AND logical_date >= ? AND logical_date <= ?
          GROUP BY logical_date`
      )
      .bind(user.id, start, end)
      .all<{ logical_date: string; day_pts: number }>(),
  ]);

  const dayStatusMap: Record<string, 'ideal' | 'floor'> = {};
  for (const row of monthPointsRes.results ?? []) {
    const pts = Number(row.day_pts ?? 0);
    if (pts >= rulesLoaded.streakRules.idealPoints) {
      dayStatusMap[row.logical_date] = 'ideal';
    } else if (pts >= rulesLoaded.streakRules.floorPoints) {
      dayStatusMap[row.logical_date] = 'floor';
    }
  }

  return NextResponse.json({
    ok: true,
    month: monthYm,
    logicalToday,
    items,
    dayStatusMap,
  });
}
