import { addLogicalDays } from '../time';
import type { LogicalDate } from '../types';

export type InaraTaskStatus = 'todo' | 'doing' | 'done';
export type InaraTaskPriority = 'low' | 'normal' | 'high';
export type InaraTaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type InaraAreaKey =
  | 'cozinha'
  | 'banheiro'
  | 'sala'
  | 'quarto'
  | 'lavanderia'
  | 'pets'
  | 'geral';
export type ShoppingCategoryKey =
  | 'mercado'
  | 'limpeza'
  | 'hortifruti'
  | 'pets'
  | 'farmacia'
  | 'casa';

export const INARA_AREAS: { key: InaraAreaKey; label: string }[] = [
  { key: 'geral', label: 'Geral' },
  { key: 'cozinha', label: 'Cozinha' },
  { key: 'banheiro', label: 'Banheiro' },
  { key: 'sala', label: 'Sala' },
  { key: 'quarto', label: 'Quarto' },
  { key: 'lavanderia', label: 'Lavanderia' },
  { key: 'pets', label: 'Pets' },
];

export const INARA_PRIORITIES: { key: InaraTaskPriority; label: string }[] = [
  { key: 'low', label: 'Baixa' },
  { key: 'normal', label: 'Normal' },
  { key: 'high', label: 'Alta' },
];

export const INARA_RECURRENCES: { key: InaraTaskRecurrence; label: string }[] = [
  { key: 'none', label: 'Única' },
  { key: 'daily', label: 'Diária' },
  { key: 'weekly', label: 'Semanal' },
  { key: 'monthly', label: 'Mensal' },
];

export const SHOPPING_CATEGORIES: { key: ShoppingCategoryKey; label: string }[] = [
  { key: 'mercado', label: 'Mercado' },
  { key: 'hortifruti', label: 'Hortifruti' },
  { key: 'limpeza', label: 'Limpeza' },
  { key: 'pets', label: 'Pets' },
  { key: 'farmacia', label: 'Farmácia' },
  { key: 'casa', label: 'Casa' },
];

export function getAreaLabel(area: string): string {
  return INARA_AREAS.find((a) => a.key === area)?.label ?? area;
}

export function getRecurrenceLabel(recurrence: InaraTaskRecurrence): string {
  return INARA_RECURRENCES.find((r) => r.key === recurrence)?.label ?? recurrence;
}

export function getShoppingCategoryLabel(category: string): string {
  return SHOPPING_CATEGORIES.find((c) => c.key === category)?.label ?? category;
}

/**
 * Computes the next YYYY-MM-DD occurrence date for a recurring Inara task.
 * Monthly recurrence clamps to the last valid day of the target month (e.g. Jan 31 -> Feb 28/29).
 */
export function computeNextRecurrenceDate(
  baseDate: LogicalDate,
  recurrence: InaraTaskRecurrence
): LogicalDate | null {
  if (recurrence === 'none') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return null;

  if (recurrence === 'daily') {
    return addLogicalDays(baseDate, 1);
  }
  if (recurrence === 'weekly') {
    return addLogicalDays(baseDate, 7);
  }

  const [yRaw, mRaw, dRaw] = baseDate.split('-').map(Number);
  const year = yRaw || 2027;
  const month = mRaw || 1;
  const day = dRaw || 1;

  const nextMonthZeroBased = month; // current month is 1-based, so this equals next month 0-based
  const targetYear = year + Math.floor(nextMonthZeroBased / 12);
  const targetMonth = (nextMonthZeroBased % 12) + 1;
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTarget);

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export type InaraTaskFilter = 'all' | 'mine' | 'today' | 'overdue' | 'done';

export interface InaraTaskFilterable {
  status: InaraTaskStatus;
  dueDate: string | null;
  assignedToUserId: string | null;
  deletedAt?: string | null;
}

export function filterInaraTasks<T extends InaraTaskFilterable>(
  tasks: T[],
  filter: InaraTaskFilter,
  currentUserId: string,
  logicalToday: LogicalDate
): T[] {
  return tasks.filter((task) => {
    if (task.deletedAt) return false;
    switch (filter) {
      case 'done':
        return task.status === 'done';
      case 'mine':
        return (
          task.status !== 'done' &&
          (task.assignedToUserId === currentUserId || task.assignedToUserId === null)
        );
      case 'today':
        return task.status !== 'done' && task.dueDate === logicalToday;
      case 'overdue':
        return task.status !== 'done' && task.dueDate !== null && task.dueDate < logicalToday;
      case 'all':
      default:
        return task.status !== 'done';
    }
  });
}
