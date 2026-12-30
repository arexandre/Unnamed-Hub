import type { DayTurn, LogicalDate } from './types';

export const HUB_TIMEZONE = 'America/Sao_Paulo';
export const DAY_CUTOFF_HOUR = 4;

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const spFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: HUB_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getZonedParts(date: Date = new Date()): ZonedParts {
  const parts = spFormatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type);
    return found ? Number(found.value) : 0;
  };
  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour') % 24,
    minute: lookup('minute'),
  };
}

function formatYmd(year: number, month: number, day: number): LogicalDate {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseYmdToUtcNoon(logicalDate: LogicalDate): Date {
  const [y, m, d] = logicalDate.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function addLogicalDays(logicalDate: LogicalDate, days: number): LogicalDate {
  const dt = parseYmdToUtcNoon(logicalDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffLogicalDays(from: LogicalDate, to: LogicalDate): number {
  const a = parseYmdToUtcNoon(from).getTime();
  const b = parseYmdToUtcNoon(to).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Converts a real Date instant into the Hub logical date in America/Sao_Paulo.
 * Times from 00:00 to 03:59 still belong to the previous logical day.
 */
export function getLogicalDate(date: Date = new Date(), dayOffset = 0): LogicalDate {
  const parts = getZonedParts(date);
  const calendarDate = formatYmd(parts.year, parts.month, parts.day);
  const baseLogical = parts.hour < DAY_CUTOFF_HOUR ? addLogicalDays(calendarDate, -1) : calendarDate;
  return dayOffset === 0 ? baseLogical : addLogicalDays(baseLogical, dayOffset);
}

export function getSaoPauloClock(date: Date = new Date()): {
  dateLabel: string;
  timeLabel: string;
  hour: number;
  minute: number;
  isLateNightWindow: boolean;
} {
  const parts = getZonedParts(date);
  return {
    dateLabel: `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`,
    timeLabel: `${pad2(parts.hour)}:${pad2(parts.minute)}`,
    hour: parts.hour,
    minute: parts.minute,
    isLateNightWindow: parts.hour < DAY_CUTOFF_HOUR,
  };
}

export function getCurrentTurn(date: Date = new Date()): DayTurn {
  const { hour } = getZonedParts(date);
  return hour >= DAY_CUTOFF_HOUR && hour < 18 ? 'manha' : 'noite';
}

export function getWeekBounds(logicalDate: LogicalDate): {
  start: LogicalDate;
  end: LogicalDate;
} {
  const dt = parseYmdToUtcNoon(logicalDate);
  const dayOfWeek = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffFromMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = addLogicalDays(logicalDate, diffFromMonday);
  const end = addLogicalDays(start, 6);
  return { start, end };
}

export function getMonthBounds(logicalDate: LogicalDate): {
  start: LogicalDate;
  end: LogicalDate;
} {
  const [y, m] = logicalDate.split('-').map(Number);
  const start = formatYmd(y, m, 1);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = formatYmd(y, m, lastDay);
  return { start, end };
}

const WEEKDAY_LONG = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const MONTH_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function formatLogicalDatePtBr(logicalDate: LogicalDate): string {
  const dt = parseYmdToUtcNoon(logicalDate);
  const weekday = WEEKDAY_LONG[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const month = MONTH_LONG[dt.getUTCMonth()];
  return `${weekday}, ${day} de ${month}`;
}

export function formatShortDate(logicalDate: LogicalDate): string {
  const [, m, d] = logicalDate.split('-');
  return `${d}/${m}`;
}

export function formatWeekdayInitial(logicalDate: LogicalDate): string {
  const dt = parseYmdToUtcNoon(logicalDate);
  return WEEKDAY_SHORT[dt.getUTCDay()];
}

export function formatTimePtBr(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '--:--';
  const parts = getZonedParts(dt);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}
