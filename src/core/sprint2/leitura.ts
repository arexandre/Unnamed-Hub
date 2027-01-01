import { addLogicalDays, getMonthBounds } from '../time';
import type { LogicalDate } from '../types';

export type ReadingInputMode = 'pages_read' | 'end_page';

export type ReadingDeltaResult =
  | {
      ok: true;
      pagesRead: number;
      newCurrentPage: number;
      reachedEnd: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function computeReadingSessionDelta(input: {
  currentPage: number;
  totalPages: number | null;
  mode: ReadingInputMode;
  value: number;
}): ReadingDeltaResult {
  const current = Math.max(0, Math.floor(input.currentPage || 0));
  const total =
    typeof input.totalPages === 'number' && Number.isFinite(input.totalPages) && input.totalPages > 0
      ? Math.floor(input.totalPages)
      : null;

  if (!Number.isFinite(input.value)) {
    return { ok: false, error: 'Informe um número válido de páginas.' };
  }

  const raw = Math.round(input.value);

  if (input.mode === 'pages_read') {
    if (raw <= 0) {
      return { ok: false, error: 'Informe ao menos 1 página lida.' };
    }
    const tentativeEnd = current + raw;
    const newCurrentPage = total !== null ? Math.min(total, tentativeEnd) : tentativeEnd;
    const pagesRead = total !== null ? Math.max(0, newCurrentPage - current) : raw;
    if (total !== null && current >= total) {
      return {
        ok: true,
        pagesRead: raw,
        newCurrentPage: total,
        reachedEnd: true,
      };
    }
    return {
      ok: true,
      pagesRead,
      newCurrentPage,
      reachedEnd: total !== null && newCurrentPage >= total,
    };
  }

  if (raw <= current) {
    return {
      ok: false,
      error: `A página atual deve ser maior que ${current}.`,
    };
  }

  const newCurrentPage = total !== null ? Math.min(total, raw) : raw;
  const pagesRead = newCurrentPage - current;
  if (pagesRead <= 0) {
    return {
      ok: false,
      error: `Você já chegou ao final deste livro (${total} págs).`,
    };
  }

  return {
    ok: true,
    pagesRead,
    newCurrentPage,
    reachedEnd: total !== null && newCurrentPage >= total,
  };
}

export function computeReadingPageRevert(currentPage: number, pagesRead: number): number {
  const curr = Math.max(0, Math.floor(currentPage || 0));
  const delta = Math.max(0, Math.floor(pagesRead || 0));
  return Math.max(0, curr - delta);
}

export interface ReadingSessionCountable {
  businessDate: LogicalDate;
  pagesRead: number;
  minutes: number | null;
  deletedAt?: string | null;
}

export interface ReadingPeriodTotals {
  weekPages: number;
  monthPages: number;
  weekSessions: number;
  monthSessions: number;
  weekMinutes: number;
  monthMinutes: number;
}

export function computeReadingPeriodTotals(
  sessions: ReadingSessionCountable[],
  logicalToday: LogicalDate
): ReadingPeriodTotals {
  const weekStart = addLogicalDays(logicalToday, -6);
  const month = getMonthBounds(logicalToday);

  const totals: ReadingPeriodTotals = {
    weekPages: 0,
    monthPages: 0,
    weekSessions: 0,
    monthSessions: 0,
    weekMinutes: 0,
    monthMinutes: 0,
  };

  for (const s of sessions) {
    if (s.deletedAt) continue;
    const pages = Math.max(0, Math.round(s.pagesRead || 0));
    const mins = Math.max(0, Math.round(s.minutes || 0));
    if (s.businessDate >= weekStart && s.businessDate <= logicalToday) {
      totals.weekPages += pages;
      totals.weekSessions += 1;
      totals.weekMinutes += mins;
    }
    if (s.businessDate >= month.start && s.businessDate <= month.end) {
      totals.monthPages += pages;
      totals.monthSessions += 1;
      totals.monthMinutes += mins;
    }
  }

  return totals;
}
