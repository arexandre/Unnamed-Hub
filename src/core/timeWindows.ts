import type { ModuleId } from './types';

export interface TimeWindow {
  id: string;
  userId: string;
  name: string;
  startHhmm: string; // HH:MM
  endHhmm: string;   // HH:MM
  moduleIds: ModuleId[];
  sortOrder: number;
  isActive: boolean;
}

export interface DefaultWindowTemplate {
  name: string;
  startHhmm: string;
  endHhmm: string;
  moduleIds: ModuleId[];
  sortOrder: number;
}

export const DEFAULT_TIME_WINDOW_TEMPLATES: DefaultWindowTemplate[] = [
  {
    name: 'Manhã',
    startHhmm: '05:00',
    endHhmm: '12:00',
    moduleIds: ['avenca', 'academia', 'companero'],
    sortOrder: 0,
  },
  {
    name: 'Tarde',
    startHhmm: '12:00',
    endHhmm: '18:00',
    moduleIds: ['companero', 'inara', 'layers'],
    sortOrder: 1,
  },
  {
    name: 'Noite',
    startHhmm: '18:00',
    endHhmm: '04:00',
    moduleIds: ['avenca', 'leitura', 'companero', 'financas'],
    sortOrder: 2,
  },
];

export function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return ((h % 24) + 24) % 24 * 60 + Math.max(0, Math.min(59, Math.floor(m)));
}

export function isValidHhmm(hhmm: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm);
}

/**
 * Checks whether a clock time (HH:MM) falls inside [startHhmm, endHhmm).
 * Properly handles overnight windows (e.g., 18:00 -> 04:00).
 */
export function isTimeInWindow(nowHhmm: string, startHhmm: string, endHhmm: string): boolean {
  const now = hhmmToMinutes(nowHhmm);
  const start = hhmmToMinutes(startHhmm);
  const end = hhmmToMinutes(endHhmm);

  if (start === end) return true;
  if (start < end) {
    return now >= start && now < end;
  }
  // Overnight wrap (e.g., 18:00 to 04:00)
  return now >= start || now < end;
}

export function getActiveTimeWindow(
  windows: TimeWindow[],
  nowHhmm: string
): TimeWindow | null {
  const activeSorted = windows
    .filter((w) => w.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return activeSorted.find((w) => isTimeInWindow(nowHhmm, w.startHhmm, w.endHhmm)) ?? null;
}

export function formatSaoPauloHhmm(date: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
