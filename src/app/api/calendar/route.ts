import { NextResponse } from 'next/server';
import { isModuleAllowedForUser } from '@/core/auth/policies';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidIsoDate, expandRecurringItems } from '@/core/calendar/recurrence';
import {
  buildProtectedDateList,
  loadCalendarCategories,
  loadUserOccurrenceLogs,
  mapRecurringRow,
  mapScheduleRow,
  mapTimeOffRow,
  type ExternalEventRow,
  type RecurringItemRow,
  type ScheduleRow,
  type TimeOffRow,
} from '@/core/db/calendarService';
import {
  mapFinanceRecurringBill,
  mapFinanceTransaction,
  type FinanceRecurringBillRow,
  type FinanceTransactionRow,
} from '@/core/db/financesService';
import { loadUserAllowedModules } from '@/core/db/policiesService';
import { loadUserRules } from '@/core/db/rulesService';
import {
  formatBRL,
  projectRecurringBillsForRange,
} from '@/core/finances/money';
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
  priority?: string | null;
  due_date: string | null;
  due_time?: string | null;
  board_status?: string | null;
  assigned_to_name?: string | null;
  seq_id?: number | null;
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
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const logicalToday = getLogicalDate(new Date());
  const url = new URL(request.url);
  const fromParam = url.searchParams.get('from');
  const toParam = url.searchParams.get('to');
  const monthParam = url.searchParams.get('month');

  const monthYm =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)
      ? fromParam.slice(0, 7)
      : logicalToday.slice(0, 7);

  const monthRange = getMonthRange(monthYm);
  const start = fromParam && isValidIsoDate(fromParam) ? fromParam : monthRange.start;
  const end = toParam && isValidIsoDate(toParam) && toParam >= start ? toParam : monthRange.end;
  const canSeeHousehold = user.inHousehold;
  const allowedModules = await loadUserAllowedModules(db, user.id);
  const canSeeFinancas = isModuleAllowedForUser(allowedModules, 'financas');

  const [
    calEventsRes,
    inaraTasksRes,
    workoutsRes,
    readingsRes,
    avencaLogsRes,
    goalsRes,
    rulesLoaded,
    monthPointsRes,
    recurringRes,
    occLogs,
    schedulesRes,
    timeOffRes,
    categories,
    extEventsRes,
    finBillsRes,
    finTxRes,
  ] = await Promise.all([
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
            `SELECT t.id, t.title, t.area, t.status, t.priority, t.due_date,
                    m.due_time, m.board_status, m.seq_id,
                    u.display_name AS assigned_to_name
               FROM inara_tasks t
               LEFT JOIN inara_task_meta m ON m.task_id = t.id
               LEFT JOIN users u ON u.id = t.assigned_to_user_id
              WHERE t.deleted_at IS NULL
                AND COALESCE(m.is_archived, 0) = 0
                AND t.due_date IS NOT NULL
                AND t.due_date >= ? AND t.due_date <= ?
              ORDER BY t.due_date ASC, COALESCE(m.due_time, '99:99') ASC`
          )
          .bind(start, end)
          .all<InaraTaskRow>()
          .catch(() =>
            db
              .prepare(
                `SELECT id, title, area, status, priority, due_date
                   FROM inara_tasks
                  WHERE deleted_at IS NULL
                    AND due_date IS NOT NULL
                    AND due_date >= ? AND due_date <= ?
                  ORDER BY due_date ASC`
              )
              .bind(start, end)
              .all<InaraTaskRow>()
          )
      : db
          .prepare(
            `SELECT t.id, t.title, t.area, t.status, t.priority, t.due_date,
                    m.due_time, m.board_status, m.seq_id,
                    u.display_name AS assigned_to_name
               FROM inara_tasks t
               LEFT JOIN inara_task_meta m ON m.task_id = t.id
               LEFT JOIN users u ON u.id = t.assigned_to_user_id
              WHERE t.deleted_at IS NULL
                AND COALESCE(m.is_archived, 0) = 0
                AND (t.assigned_to_user_id = ? OR t.created_by_user_id = ?)
                AND t.due_date IS NOT NULL
                AND t.due_date >= ? AND t.due_date <= ?
              ORDER BY t.due_date ASC, COALESCE(m.due_time, '99:99') ASC`
          )
          .bind(user.id, user.id, start, end)
          .all<InaraTaskRow>()
          .catch(() =>
            db
              .prepare(
                `SELECT id, title, area, status, priority, due_date
                   FROM inara_tasks
                  WHERE deleted_at IS NULL
                    AND (assigned_to_user_id = ? OR created_by_user_id = ?)
                    AND due_date IS NOT NULL
                    AND due_date >= ? AND due_date <= ?
                  ORDER BY due_date ASC`
              )
              .bind(user.id, user.id, start, end)
              .all<InaraTaskRow>()
          ),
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
    canSeeHousehold
      ? db
          .prepare(
            `SELECT r.id, r.user_id, r.title, r.category_id, c.name AS category_name, c.color_token AS category_color,
                    r.start_date, r.end_date, r.start_time, r.end_time, r.recurrence_type,
                    r.recurrence_days_json, r.recurrence_day_of_month, r.is_actionable,
                    r.blocks_inara, r.is_household, r.notes, r.created_at, r.updated_at
               FROM calendar_recurring_items r
               LEFT JOIN calendar_categories c ON c.id = r.category_id
              WHERE (r.user_id = ? OR r.is_household = 1)
                AND r.deleted_at IS NULL
              ORDER BY r.title ASC`
          )
          .bind(user.id)
          .all<RecurringItemRow>()
          .catch(() => ({ results: [] as RecurringItemRow[] }))
      : db
          .prepare(
            `SELECT r.id, r.user_id, r.title, r.category_id, c.name AS category_name, c.color_token AS category_color,
                    r.start_date, r.end_date, r.start_time, r.end_time, r.recurrence_type,
                    r.recurrence_days_json, r.recurrence_day_of_month, r.is_actionable,
                    r.blocks_inara, r.is_household, r.notes, r.created_at, r.updated_at
               FROM calendar_recurring_items r
               LEFT JOIN calendar_categories c ON c.id = r.category_id
              WHERE r.user_id = ? AND r.deleted_at IS NULL
              ORDER BY r.title ASC`
          )
          .bind(user.id)
          .all<RecurringItemRow>()
          .catch(() => ({ results: [] as RecurringItemRow[] })),
    loadUserOccurrenceLogs(db, user.id, start, end).catch(() => []),
    db
      .prepare(
        `SELECT id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at
           FROM user_availability_schedules
          WHERE user_id = ? AND is_active = 1
          ORDER BY block_type ASC, start_time ASC`
      )
      .bind(user.id)
      .all<ScheduleRow>()
      .catch(() => ({ results: [] as ScheduleRow[] })),
    db
      .prepare(
        `SELECT id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at
           FROM user_time_off
          WHERE user_id = ? AND deleted_at IS NULL
            AND end_date >= ? AND start_date <= ?
          ORDER BY start_date ASC`
      )
      .bind(user.id, start, end)
      .all<TimeOffRow>()
      .catch(() => ({ results: [] as TimeOffRow[] })),
    loadCalendarCategories(db, user.id).catch(() => []),
    db
      .prepare(
        `SELECT id, user_id, external_uid, title, event_date, start_time, end_time, is_all_day, blocks_inara, synced_at
           FROM calendar_external_events
          WHERE user_id = ? AND event_date >= ? AND event_date <= ?
          ORDER BY event_date ASC, start_time ASC`
      )
      .bind(user.id, start, end)
      .all<ExternalEventRow>()
      .catch(() => ({ results: [] as ExternalEventRow[] })),
    canSeeFinancas
      ? db
          .prepare(
            `SELECT * FROM finance_recurring_bills
              WHERE user_id = ? AND is_active = 1`
          )
          .bind(user.id)
          .all<FinanceRecurringBillRow>()
          .catch(() => ({ results: [] as FinanceRecurringBillRow[] }))
      : Promise.resolve({ results: [] as FinanceRecurringBillRow[] }),
    canSeeFinancas
      ? db
          .prepare(
            `SELECT * FROM finance_transactions
              WHERE user_id = ? AND deleted_at IS NULL
                AND tx_date >= ? AND tx_date <= ?`
          )
          .bind(user.id, start, end)
          .all<FinanceTransactionRow>()
          .catch(() => ({ results: [] as FinanceTransactionRow[] }))
      : Promise.resolve({ results: [] as FinanceTransactionRow[] }),
  ]);

  const financeTxMapped = (finTxRes.results ?? []).map(mapFinanceTransaction);
  const financeBillsMapped = (finBillsRes.results ?? []).map(mapFinanceRecurringBill);
  const projectedBills = canSeeFinancas
    ? projectRecurringBillsForRange(
        financeBillsMapped,
        start,
        end,
        financeTxMapped,
        logicalToday
      )
    : [];

  const financeItems = [
    ...projectedBills.map((bill) => ({
      id: `fbill_${bill.billId}_${bill.dueDate}`,
      source: 'finance_bill' as const,
      date: bill.dueDate,
      title: `${bill.txType === 'income' ? 'Receita' : 'Conta'}: ${bill.title}`,
      subtitle: `${formatBRL(bill.amountCents)} · ${
        bill.isPaid ? 'Paga' : bill.isOverdue ? 'Atrasada' : 'Pendente'
      }`,
      completed: bill.isPaid,
      tone: bill.isPaid
        ? ('green' as const)
        : bill.isOverdue
        ? ('red' as const)
        : bill.txType === 'income'
        ? ('primary' as const)
        : ('ochre' as const),
    })),
    ...financeTxMapped
      .filter((tx) => tx.status === 'pending' && !tx.recurringBillId)
      .map((tx) => ({
        id: `ftx_${tx.id}`,
        source: 'finance_transaction' as const,
        date: tx.txDate,
        title: tx.title,
        subtitle: `${formatBRL(tx.amountCents)} · Pendente`,
        completed: false,
        tone: tx.txType === 'income' ? ('primary' as const) : ('ochre' as const),
      })),
  ];

  const items = aggregateCalendarItems({
    monthYm,
    fromDate: start,
    toDate: end,
    financeItems,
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
      priority: r.priority ?? null,
      dueDate: r.due_date,
      dueTime: r.due_time ?? null,
      boardStatus: r.board_status ?? null,
      assignedToName: r.assigned_to_name ?? null,
      seqId: r.seq_id !== null && r.seq_id !== undefined ? Number(r.seq_id) : null,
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

  const recurringDefinitions = (recurringRes.results ?? []).map(mapRecurringRow);
  const recurringOccurrences = expandRecurringItems(recurringDefinitions, occLogs, start, end);
  const schedules = (schedulesRes.results ?? []).map(mapScheduleRow);
  const timeOff = (timeOffRes.results ?? []).map(mapTimeOffRow);
  const protectedDates = buildProtectedDateList(timeOff, start, end);

  const dayStatusMap: Record<string, 'ideal' | 'floor' | 'protected_time_off'> = {};
  for (const d of protectedDates) {
    dayStatusMap[d] = 'protected_time_off';
  }
  for (const row of monthPointsRes.results ?? []) {
    const pts = Number(row.day_pts ?? 0);
    if (pts >= rulesLoaded.streakRules.idealPoints) {
      dayStatusMap[row.logical_date] = 'ideal';
    } else if (pts >= rulesLoaded.streakRules.floorPoints) {
      dayStatusMap[row.logical_date] = 'floor';
    }
  }

  const externalEvents = (extEventsRes.results ?? []).map((ev) => ({
    id: ev.id,
    externalUid: ev.external_uid,
    title: ev.title,
    eventDate: ev.event_date,
    startTime: ev.start_time,
    endTime: ev.end_time,
    isAllDay: ev.is_all_day === 1,
    blocksInara: ev.blocks_inara === 1,
  }));

  return NextResponse.json({
    ok: true,
    month: monthYm,
    from: start,
    to: end,
    logicalToday,
    items,
    recurringOccurrences,
    recurringDefinitions: recurringDefinitions.map((r) => ({
      id: r.id,
      title: r.title,
      categoryId: r.categoryId,
      categoryName: r.categoryName ?? null,
      categoryColor: r.categoryColor ?? 'cobalt',
      startDate: r.startDate,
      endDate: r.endDate,
      startTime: r.startTime,
      endTime: r.endTime,
      recurrenceType: r.recurrenceType,
      recurrenceDays: r.recurrenceDays,
      recurrenceDayOfMonth: r.recurrenceDayOfMonth,
      isActionable: r.isActionable,
      blocksInara: r.blocksInara,
      isHousehold: r.isHousehold,
      notes: r.notes,
    })),
    schedules,
    timeOff,
    categories,
    externalEvents,
    dayStatusMap,
  });
}
