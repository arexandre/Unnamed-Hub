export type RecurrenceType =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'monthly_day'
  | 'monthly_last_business_day'
  | 'yearly';

export type CalendarCategoryColorToken =
  | 'cobalt'
  | 'green'
  | 'red'
  | 'amber'
  | 'ink'
  | 'plum';

export type OccurrenceStatus = 'pending' | 'done' | 'skipped';

export interface CalendarRecurringItemInput {
  id: string;
  userId: string;
  title: string;
  categoryId: string | null;
  categoryName?: string | null;
  categoryColor?: CalendarCategoryColorToken | null;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  recurrenceType: RecurrenceType;
  recurrenceDays: number[]; // 0=Sun..6=Sat
  recurrenceDayOfMonth: number | null; // 1..31
  isActionable: boolean;
  blocksInara: boolean;
  isHousehold: boolean;
  notes: string;
}

export interface CalendarOccurrenceLogInput {
  itemId: string;
  occurrenceDate: string;
  status: 'done' | 'skipped';
  completedAt: string;
}

export interface ExpandedRecurringOccurrence {
  occurrenceKey: string;
  itemId: string;
  occurrenceDate: string;
  title: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: CalendarCategoryColorToken;
  startTime: string | null;
  endTime: string | null;
  recurrenceType: RecurrenceType;
  isActionable: boolean;
  blocksInara: boolean;
  isHousehold: boolean;
  notes: string;
  occurrenceStatus: OccurrenceStatus;
  completedAt: string | null;
}

export const CALENDAR_CATEGORY_COLORS: {
  key: CalendarCategoryColorToken;
  label: string;
}[] = [
  { key: 'cobalt', label: 'Cobalto' },
  { key: 'green', label: 'Verde' },
  { key: 'red', label: 'Cereja' },
  { key: 'amber', label: 'Âmbar' },
  { key: 'plum', label: 'Ameixa' },
  { key: 'ink', label: 'Grafite' },
];

export const RECURRENCE_TYPE_LABELS: Record<RecurrenceType, string> = {
  none: 'Única',
  daily: 'Diária',
  weekly: 'Semanal',
  monthly_day: 'Mensal (dia fixo)',
  monthly_last_business_day: 'Último dia útil do mês',
  yearly: 'Anual',
};

export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function getDaysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

export function clampDayOfMonth(year: number, month1to12: number, targetDay: number): number {
  const maxDay = getDaysInMonth(year, month1to12);
  const safeTarget = Number.isFinite(targetDay) ? Math.floor(targetDay) : 1;
  return Math.max(1, Math.min(maxDay, safeTarget));
}

export function getLastBusinessDayOfMonth(year: number, month1to12: number): number {
  const lastDay = getDaysInMonth(year, month1to12);
  const weekday = new Date(Date.UTC(year, month1to12 - 1, lastDay, 12, 0, 0)).getUTCDay();
  if (weekday === 0) return lastDay - 2; // Sunday -> Friday
  if (weekday === 6) return lastDay - 1; // Saturday -> Friday
  return lastDay;
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map((part) => Number(part));
  return { year: y, month: m, day: d };
}

export function formatDateParts(year: number, month1to12: number, day: number): string {
  const mm = String(month1to12).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function getWeekdayOfIsoDate(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
}

export function addIsoDays(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays, 12, 0, 0));
  return formatDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function parseRecurrenceDaysJson(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    for (const v of parsed) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0 && n <= 6) {
        seen.add(n);
      }
    }
    return [...seen].sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function occursOnDate(item: CalendarRecurringItemInput, dateStr: string): boolean {
  if (!isValidIsoDate(item.startDate) || !isValidIsoDate(dateStr)) return false;
  if (dateStr < item.startDate) return false;
  if (item.endDate && isValidIsoDate(item.endDate) && dateStr > item.endDate) return false;

  const target = parseDateParts(dateStr);
  const start = parseDateParts(item.startDate);

  switch (item.recurrenceType) {
    case 'none':
      return dateStr === item.startDate;
    case 'daily':
      return true;
    case 'weekly': {
      const allowedDays =
        item.recurrenceDays.length > 0
          ? item.recurrenceDays
          : [getWeekdayOfIsoDate(item.startDate)];
      return allowedDays.includes(getWeekdayOfIsoDate(dateStr));
    }
    case 'monthly_day': {
      const wantedDay = item.recurrenceDayOfMonth ?? start.day;
      const clamped = clampDayOfMonth(target.year, target.month, wantedDay);
      return target.day === clamped;
    }
    case 'monthly_last_business_day': {
      const lastBiz = getLastBusinessDayOfMonth(target.year, target.month);
      return target.day === lastBiz;
    }
    case 'yearly': {
      if (target.month !== start.month) return false;
      const clamped = clampDayOfMonth(target.year, target.month, start.day);
      return target.day === clamped;
    }
    default:
      return false;
  }
}

export function enumerateDateRange(fromDate: string, toDate: string, maxDays = 400): string[] {
  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate) || fromDate > toDate) return [];
  const dates: string[] = [];
  let cursor = fromDate;
  for (let i = 0; i < maxDays; i += 1) {
    dates.push(cursor);
    if (cursor >= toDate) break;
    cursor = addIsoDays(cursor, 1);
  }
  return dates;
}

export function expandRecurringItems(
  items: CalendarRecurringItemInput[],
  occurrenceLogs: CalendarOccurrenceLogInput[],
  fromDate: string,
  toDate: string
): ExpandedRecurringOccurrence[] {
  const dates = enumerateDateRange(fromDate, toDate);
  if (dates.length === 0 || items.length === 0) return [];

  const logMap = new Map<string, CalendarOccurrenceLogInput>();
  for (const log of occurrenceLogs) {
    logMap.set(`${log.itemId}:${log.occurrenceDate}`, log);
  }

  const out: ExpandedRecurringOccurrence[] = [];

  for (const item of items) {
    for (const dateStr of dates) {
      if (!occursOnDate(item, dateStr)) continue;
      const log = logMap.get(`${item.id}:${dateStr}`);
      out.push({
        occurrenceKey: `${item.id}:${dateStr}`,
        itemId: item.id,
        occurrenceDate: dateStr,
        title: item.title,
        categoryId: item.categoryId,
        categoryName: item.categoryName ?? null,
        categoryColor: item.categoryColor ?? 'cobalt',
        startTime: item.startTime,
        endTime: item.endTime,
        recurrenceType: item.recurrenceType,
        isActionable: item.isActionable,
        blocksInara: item.blocksInara,
        isHousehold: item.isHousehold,
        notes: item.notes,
        occurrenceStatus: log ? log.status : 'pending',
        completedAt: log ? log.completedAt : null,
      });
    }
  }

  out.sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) {
      return a.occurrenceDate.localeCompare(b.occurrenceDate);
    }
    const ta = a.startTime ?? '99:99';
    const tb = b.startTime ?? '99:99';
    if (ta !== tb) return ta.localeCompare(tb);
    return a.title.localeCompare(b.title);
  });

  return out;
}
