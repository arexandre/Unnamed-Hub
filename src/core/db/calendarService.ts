import {
  evaluateUserAvailability,
  type AvailabilityBlockType,
  type AvailabilityScheduleInput,
  type BusyIntervalInput,
  type TimeOffInput,
  type TimeOffKind,
  type UserAvailabilityEvaluation,
} from '../calendar/availabilityEngine';
import {
  enumerateDateRange,
  expandRecurringItems,
  parseRecurrenceDaysJson,
  type CalendarCategoryColorToken,
  type CalendarOccurrenceLogInput,
  type CalendarRecurringItemInput,
  type RecurrenceType,
} from '../calendar/recurrence';
import type { D1Database } from './d1';

export interface ScheduleRow {
  id: string;
  user_id: string;
  block_type: AvailabilityBlockType;
  label: string;
  days_of_week_json: string;
  start_time: string;
  end_time: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface TimeOffRow {
  id: string;
  user_id: string;
  kind: TimeOffKind;
  title: string;
  start_date: string;
  end_date: string;
  hide_work_blocks: number;
  pause_streak: number;
  unavailable_for_inara: number;
  notes: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  color_token: CalendarCategoryColorToken;
  created_at: string;
  updated_at: string;
}

export interface RecurringItemRow {
  id: string;
  user_id: string;
  title: string;
  category_id: string | null;
  category_name: string | null;
  category_color: CalendarCategoryColorToken | null;
  start_date: string;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  recurrence_type: RecurrenceType;
  recurrence_days_json: string;
  recurrence_day_of_month: number | null;
  is_actionable: number;
  blocks_inara: number;
  is_household: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ExternalEventRow {
  id: string;
  user_id: string;
  external_uid: string;
  title: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  is_all_day: number;
  blocks_inara: number;
  synced_at: string;
}

export interface OccurrenceLogRow {
  id: string;
  item_id: string;
  user_id: string;
  occurrence_date: string;
  status: 'done' | 'skipped';
  completed_at: string;
}

export function mapScheduleRow(row: ScheduleRow): AvailabilityScheduleInput {
  return {
    id: row.id,
    blockType: row.block_type === 'sleep' ? 'sleep' : 'work',
    label: row.label,
    daysOfWeek: parseRecurrenceDaysJson(row.days_of_week_json),
    startTime: row.start_time,
    endTime: row.end_time,
    isActive: row.is_active === 1,
  };
}

export function mapTimeOffRow(row: TimeOffRow): TimeOffInput {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    hideWorkBlocks: row.hide_work_blocks === 1,
    pauseStreak: row.pause_streak === 1,
    unavailableForInara: row.unavailable_for_inara === 1,
    notes: row.notes ?? '',
  };
}

export function mapRecurringRow(row: RecurringItemRow): CalendarRecurringItemInput {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColor: row.category_color ?? 'cobalt',
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    recurrenceType: row.recurrence_type,
    recurrenceDays: parseRecurrenceDaysJson(row.recurrence_days_json),
    recurrenceDayOfMonth: row.recurrence_day_of_month,
    isActionable: row.is_actionable === 1,
    blocksInara: row.blocks_inara === 1,
    isHousehold: row.is_household === 1,
    notes: row.notes ?? '',
  };
}

export interface HouseholdMemberAvailability {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  availability: UserAvailabilityEvaluation;
}

export async function loadUserAvailabilityBundle(
  db: D1Database,
  userId: string,
  fromDate: string,
  toDate: string
): Promise<{
  schedules: AvailabilityScheduleInput[];
  timeOff: TimeOffInput[];
  busyEvents: BusyIntervalInput[];
}> {
  try {
    const [schedRes, timeOffRes, recRes, extRes] = await Promise.all([
      db
        .prepare(
          `SELECT id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at
             FROM user_availability_schedules
            WHERE user_id = ? AND is_active = 1
            ORDER BY block_type ASC, start_time ASC`
        )
        .bind(userId)
        .all<ScheduleRow>(),
      db
        .prepare(
          `SELECT id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at
             FROM user_time_off
            WHERE user_id = ? AND deleted_at IS NULL
              AND end_date >= ? AND start_date <= ?
            ORDER BY start_date ASC`
        )
        .bind(userId, fromDate, toDate)
        .all<TimeOffRow>(),
      db
        .prepare(
          `SELECT r.id, r.user_id, r.title, r.category_id, NULL AS category_name, NULL AS category_color,
                  r.start_date, r.end_date, r.start_time, r.end_time, r.recurrence_type,
                  r.recurrence_days_json, r.recurrence_day_of_month, r.is_actionable,
                  r.blocks_inara, r.is_household, r.notes, r.created_at, r.updated_at
             FROM calendar_recurring_items r
            WHERE r.user_id = ? AND r.deleted_at IS NULL AND r.blocks_inara = 1`
        )
        .bind(userId)
        .all<RecurringItemRow>(),
      db
        .prepare(
          `SELECT id, user_id, external_uid, title, event_date, start_time, end_time, is_all_day, blocks_inara, synced_at
             FROM calendar_external_events
            WHERE user_id = ? AND blocks_inara = 1
              AND event_date >= ? AND event_date <= ?`
        )
        .bind(userId, fromDate, toDate)
        .all<ExternalEventRow>(),
    ]);

    const expandedBusy = expandRecurringItems(
      (recRes.results ?? []).map(mapRecurringRow),
      [],
      fromDate,
      toDate
    ).map<BusyIntervalInput>((occ) => ({
      id: occ.occurrenceKey,
      title: occ.title,
      eventDate: occ.occurrenceDate,
      startTime: occ.startTime,
      endTime: occ.endTime,
      isAllDay: !occ.startTime,
      blocksInara: true,
      source: 'recurring',
    }));

    const extBusy = (extRes.results ?? []).map<BusyIntervalInput>((ev) => ({
      id: ev.id,
      title: ev.title,
      eventDate: ev.event_date,
      startTime: ev.start_time,
      endTime: ev.end_time,
      isAllDay: ev.is_all_day === 1,
      blocksInara: ev.blocks_inara === 1,
      source: 'google',
    }));

    return {
      schedules: (schedRes.results ?? []).map(mapScheduleRow),
      timeOff: (timeOffRes.results ?? []).map(mapTimeOffRow),
      busyEvents: [...expandedBusy, ...extBusy],
    };
  } catch {
    return { schedules: [], timeOff: [], busyEvents: [] };
  }
}

export async function loadHouseholdAvailability(
  db: D1Database,
  nowDate: string,
  nowHhmm: string
): Promise<HouseholdMemberAvailability[]> {
  try {
    const membersRes = await db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.role
           FROM users u
           LEFT JOIN auth_users au ON au.id = u.id
          WHERE u.in_household = 1
            AND u.role != 'admin'
            AND (au.id IS NULL OR au.is_active = 1)
          ORDER BY u.display_name ASC`
      )
      .all<{ id: string; username: string; display_name: string; role: string }>();

    const members = membersRes.results ?? [];
    if (members.length === 0) return [];

    const results = await Promise.all(
      members.map(async (member) => {
        const bundle = await loadUserAvailabilityBundle(db, member.id, nowDate, nowDate);
        return {
          userId: member.id,
          username: member.username,
          displayName: member.display_name,
          role: member.role,
          availability: evaluateUserAvailability({
            nowDate,
            nowHhmm,
            schedules: bundle.schedules,
            timeOff: bundle.timeOff,
            busyEvents: bundle.busyEvents,
          }),
        };
      })
    );

    return results;
  } catch {
    return [];
  }
}

export function buildProtectedDateList(
  timeOff: TimeOffInput[],
  fromDate: string,
  toDate: string
): string[] {
  const protectedDates = new Set<string>();
  for (const entry of timeOff) {
    if (!entry.pauseStreak) continue;
    const start = entry.startDate > fromDate ? entry.startDate : fromDate;
    const end = entry.endDate < toDate ? entry.endDate : toDate;
    if (start > end) continue;
    for (const dateStr of enumerateDateRange(start, end)) {
      protectedDates.add(dateStr);
    }
  }
  return [...protectedDates].sort();
}

export async function loadCalendarCategories(db: D1Database, userId: string) {
  const res = await db
    .prepare(
      `SELECT id, user_id, name, color_token, created_at, updated_at
         FROM calendar_categories
        WHERE user_id = ?
        ORDER BY name ASC`
    )
    .bind(userId)
    .all<CategoryRow>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    colorToken: r.color_token,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function loadUserOccurrenceLogs(
  db: D1Database,
  userId: string,
  fromDate: string,
  toDate: string
): Promise<CalendarOccurrenceLogInput[]> {
  const res = await db
    .prepare(
      `SELECT item_id, occurrence_date, status, completed_at
         FROM calendar_occurrence_logs
        WHERE user_id = ? AND occurrence_date >= ? AND occurrence_date <= ?`
    )
    .bind(userId, fromDate, toDate)
    .all<{ item_id: string; occurrence_date: string; status: 'done' | 'skipped'; completed_at: string }>();
  return (res.results ?? []).map((r) => ({
    itemId: r.item_id,
    occurrenceDate: r.occurrence_date,
    status: r.status,
    completedAt: r.completed_at,
  }));
}

export function generateOpaqueToken(byteLength = 24): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}
