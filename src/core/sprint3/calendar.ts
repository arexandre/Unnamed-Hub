import type { LogicalDate } from '../types';

export type CalendarCategoryKey = 'pessoal' | 'casa' | 'saude' | 'estudo' | 'trabalho';
export type CalendarSourceFilter =
  | 'all'
  | 'pessoal'
  | 'casa'
  | 'academia'
  | 'leitura'
  | 'avenca'
  | 'metas'
  | 'financas';
export type CalendarItemSource =
  | 'calendar_event'
  | 'inara_task'
  | 'gym_workout'
  | 'reading_session'
  | 'avenca_log'
  | 'goal_deadline'
  | 'finance_bill'
  | 'finance_transaction';

export const CALENDAR_CATEGORIES: { key: CalendarCategoryKey; label: string }[] = [
  { key: 'pessoal', label: 'Pessoal' },
  { key: 'casa', label: 'Casa' },
  { key: 'saude', label: 'Saúde' },
  { key: 'estudo', label: 'Estudo' },
  { key: 'trabalho', label: 'Trabalho' },
];

export const CALENDAR_FILTERS: { key: CalendarSourceFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'pessoal', label: 'Pessoal' },
  { key: 'casa', label: 'Casa' },
  { key: 'academia', label: 'Academia' },
  { key: 'leitura', label: 'Leitura' },
  { key: 'avenca', label: 'Avenca' },
  { key: 'metas', label: 'Metas' },
  { key: 'financas', label: 'Finanças' },
];

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatMonthLabelPt(monthYm: string): string {
  const [y, m] = monthYm.split('-').map(Number);
  const name = MONTH_NAMES_PT[(m || 1) - 1] ?? monthYm;
  return `${name} ${y}`;
}

export function shiftMonthYm(monthYm: string, delta: number): string {
  const [yRaw, mRaw] = monthYm.split('-').map(Number);
  const totalMonths = (yRaw || 2027) * 12 + ((mRaw || 1) - 1) + delta;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getMonthRange(monthYm: string): { start: LogicalDate; end: LogicalDate; daysInMonth: number } {
  const [yRaw, mRaw] = monthYm.split('-').map(Number);
  const year = yRaw || 2027;
  const month = mRaw || 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`,
    daysInMonth,
  };
}

export interface CalendarCell {
  date: LogicalDate;
  day: number;
  inCurrentMonth: boolean;
}

export function buildCalendarMonthCells(monthYm: string): CalendarCell[] {
  const [yRaw, mRaw] = monthYm.split('-').map(Number);
  const year = yRaw || 2027;
  const month = mRaw || 1;
  const firstDayDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const prevYm = shiftMonthYm(monthYm, -1);
  const prevRange = getMonthRange(prevYm);
  const nextYm = shiftMonthYm(monthYm, 1);

  const cells: CalendarCell[] = [];

  for (let i = firstDayDow - 1; i >= 0; i -= 1) {
    const day = prevRange.daysInMonth - i;
    cells.push({
      date: `${prevYm}-${String(day).padStart(2, '0')}`,
      day,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      date: `${monthYm}-${String(day).padStart(2, '0')}`,
      day,
      inCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({
      date: `${nextYm}-${String(nextDay).padStart(2, '0')}`,
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export interface UnifiedCalendarItemInput {
  id: string;
  taskId?: string;
  source: CalendarItemSource;
  date: LogicalDate;
  time?: string | null;
  title: string;
  subtitle?: string;
  href: string;
  filterBucket: Exclude<CalendarSourceFilter, 'all'>;
  tone: 'primary' | 'green' | 'red' | 'ochre';
  completed?: boolean;
  editable?: boolean;
  category?: CalendarCategoryKey;
  notes?: string;
  isHousehold?: boolean;
}

export function aggregateCalendarItems(input: {
  monthYm: string;
  fromDate?: string;
  toDate?: string;
  calendarEvents: {
    id: string;
    title: string;
    eventDate: string;
    startTime: string | null;
    category: CalendarCategoryKey;
    notes: string;
    isHousehold: boolean;
  }[];
  inaraTasks: {
    id: string;
    title: string;
    area: string;
    status: string;
    dueDate: string | null;
    dueTime?: string | null;
    boardStatus?: string | null;
    assignedToName?: string | null;
    seqId?: number | null;
    priority?: string | null;
  }[];
  workouts: {
    id: string;
    businessDate: string;
    splitLabel: string;
    sessionSlot: string;
    durationMin: number | null;
  }[];
  readingSessions: {
    id: string;
    businessDate: string;
    bookTitle: string;
    pagesRead: number;
    minutes: number | null;
  }[];
  avencaLogs?: {
    id: string;
    businessDate: string;
    shift: 'manha' | 'noite';
    completedCount: number;
  }[];
  goals: {
    id: string;
    title: string;
    moduleKey: string;
    deadlineDate: string | null;
    status: string;
    currentValue: number;
    targetValue: number;
    unit: string;
  }[];
  financeItems?: {
    id: string;
    source: 'finance_bill' | 'finance_transaction';
    date: string;
    title: string;
    subtitle: string;
    completed: boolean;
    tone: 'green' | 'ochre' | 'red' | 'primary';
  }[];
}): UnifiedCalendarItemInput[] {
  const monthRange = getMonthRange(input.monthYm);
  const start = input.fromDate ?? monthRange.start;
  const end = input.toDate ?? monthRange.end;
  const inMonth = (date: string | null | undefined): date is string =>
    Boolean(date && date >= start && date <= end);

  const items: UnifiedCalendarItemInput[] = [];

  for (const ev of input.calendarEvents) {
    if (!inMonth(ev.eventDate)) continue;
    const isHouse = ev.isHousehold || ev.category === 'casa';
    items.push({
      id: `cal_${ev.id}`,
      source: 'calendar_event',
      date: ev.eventDate,
      time: ev.startTime,
      title: ev.title,
      subtitle: ev.notes || (ev.isHousehold ? 'Compromisso da casa' : ev.category),
      href: '/calendario',
      filterBucket: isHouse ? 'casa' : 'pessoal',
      tone: isHouse ? 'ochre' : 'primary',
      editable: true,
      category: ev.category,
      notes: ev.notes,
      isHousehold: ev.isHousehold,
    });
  }

  for (const task of input.inaraTasks) {
    if (!inMonth(task.dueDate)) continue;
    const completed = task.status === 'done' || task.boardStatus === 'done';
    items.push({
      id: `inara_${task.id}`,
      taskId: task.id,
      source: 'inara_task',
      date: task.dueDate,
      time: task.dueTime ?? null,
      title: task.title,
      subtitle: ['Inara', task.area, task.assignedToName].filter(Boolean).join(' · '),
      href: '/inara/tarefas',
      filterBucket: 'casa',
      tone: completed ? 'green' : task.priority === 'high' ? 'red' : 'ochre',
      completed,
    });
  }

  for (const wk of input.workouts) {
    if (!inMonth(wk.businessDate)) continue;
    items.push({
      id: `wk_${wk.id}`,
      source: 'gym_workout',
      date: wk.businessDate,
      time: null,
      title: `Treino: ${wk.splitLabel}`,
      subtitle: `${wk.sessionSlot}${wk.durationMin ? ` · ${wk.durationMin} min` : ''}`,
      href: '/academia',
      filterBucket: 'academia',
      tone: 'green',
      completed: true,
    });
  }

  for (const rd of input.readingSessions) {
    if (!inMonth(rd.businessDate)) continue;
    items.push({
      id: `rd_${rd.id}`,
      source: 'reading_session',
      date: rd.businessDate,
      time: null,
      title: `Leitura (+${rd.pagesRead} págs)`,
      subtitle: `${rd.bookTitle}${rd.minutes ? ` · ${rd.minutes} min` : ''}`,
      href: '/leitura',
      filterBucket: 'leitura',
      tone: 'primary',
      completed: true,
    });
  }

  for (const av of input.avencaLogs ?? []) {
    if (!inMonth(av.businessDate)) continue;
    items.push({
      id: `av_${av.id}`,
      source: 'avenca_log',
      date: av.businessDate,
      time: null,
      title: `Avenca · ${av.shift === 'manha' ? 'Manhã' : 'Noite'}`,
      subtitle: `${av.completedCount} etapa(s) concluída(s)`,
      href: '/avenca',
      filterBucket: 'avenca',
      tone: av.shift === 'manha' ? 'primary' : 'green',
      completed: true,
    });
  }

  for (const goal of input.goals) {
    if (!inMonth(goal.deadlineDate)) continue;
    items.push({
      id: `goal_${goal.id}`,
      source: 'goal_deadline',
      date: goal.deadlineDate,
      time: null,
      title: `Prazo: ${goal.title}`,
      subtitle: `${goal.currentValue}/${goal.targetValue} ${goal.unit}`,
      href: '/metas',
      filterBucket: 'metas',
      tone: goal.status === 'completed' ? 'green' : 'red',
      completed: goal.status === 'completed',
    });
  }

  for (const fi of input.financeItems ?? []) {
    if (!inMonth(fi.date)) continue;
    items.push({
      id: fi.id,
      source: fi.source,
      date: fi.date,
      time: null,
      title: fi.title,
      subtitle: fi.subtitle,
      href: '/financas',
      filterBucket: 'financas',
      tone: fi.tone,
      completed: fi.completed,
    });
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ta = a.time ?? '99:99';
    const tb = b.time ?? '99:99';
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
}

export function filterCalendarItems(
  items: UnifiedCalendarItemInput[],
  filter: CalendarSourceFilter
): UnifiedCalendarItemInput[] {
  if (filter === 'all') return items;
  return items.filter((item) => item.filterBucket === filter);
}
