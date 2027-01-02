export interface InaraHoliday {
  date: string;
  name: string;
  scope: 'nacional' | 'municipal';
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIso(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysToDate(year: number, month: number, day: number, offsetDays: number): string {
  const dt = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export function computeEasterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

export function getHolidaysForYear(year: number): InaraHoliday[] {
  const easter = computeEasterSunday(year);

  const list: InaraHoliday[] = [
    { date: formatIso(year, 1, 1), name: 'Confraternização Universal', scope: 'nacional' },
    {
      date: addDaysToDate(year, easter.month, easter.day, -47),
      name: 'Carnaval',
      scope: 'nacional',
    },
    {
      date: addDaysToDate(year, easter.month, easter.day, -2),
      name: 'Sexta-Feira Santa',
      scope: 'nacional',
    },
    {
      date: formatIso(year, easter.month, easter.day),
      name: 'Páscoa',
      scope: 'nacional',
    },
    { date: formatIso(year, 4, 21), name: 'Tiradentes', scope: 'nacional' },
    { date: formatIso(year, 5, 1), name: 'Dia do Trabalho', scope: 'nacional' },
    {
      date: addDaysToDate(year, easter.month, easter.day, 60),
      name: 'Corpus Christi',
      scope: 'nacional',
    },
    { date: formatIso(year, 8, 6), name: 'Bom Jesus da Lapa (Araguari-MG)', scope: 'municipal' },
    { date: formatIso(year, 8, 28), name: 'Aniversário de Araguari-MG', scope: 'municipal' },
    { date: formatIso(year, 9, 7), name: 'Independência do Brasil', scope: 'nacional' },
    { date: formatIso(year, 10, 12), name: 'Nossa Senhora Aparecida', scope: 'nacional' },
    { date: formatIso(year, 11, 2), name: 'Finados', scope: 'nacional' },
    { date: formatIso(year, 11, 15), name: 'Proclamação da República', scope: 'nacional' },
    { date: formatIso(year, 11, 20), name: 'Dia da Consciência Negra', scope: 'nacional' },
    { date: formatIso(year, 12, 25), name: 'Natal', scope: 'nacional' },
  ];

  list.sort((a, b) => a.date.localeCompare(b.date));
  return list;
}

export function getHolidayForDate(isoDate: string): InaraHoliday | null {
  const year = Number(isoDate.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  return getHolidaysForYear(year).find((h) => h.date === isoDate) ?? null;
}

export function getUpcomingHolidays(
  fromIsoDate: string,
  daysAhead = 14
): InaraHoliday[] {
  const year = Number(fromIsoDate.slice(0, 4));
  if (!Number.isFinite(year)) return [];

  const startMs = Date.parse(`${fromIsoDate}T00:00:00.000Z`);
  const endMs = startMs + daysAhead * 24 * 60 * 60 * 1000;

  const candidates = [...getHolidaysForYear(year), ...getHolidaysForYear(year + 1)];
  return candidates.filter((h) => {
    const ms = Date.parse(`${h.date}T00:00:00.000Z`);
    return ms >= startMs && ms <= endMs;
  });
}
