import { addIsoDays, getWeekdayOfIsoDate } from './recurrence';

export type AvailabilityBlockType = 'sleep' | 'work';

export type TimeOffKind = 'vacation_away' | 'day_off_home' | 'holiday' | 'medical';

export type UserAvailabilityStatus =
  | 'away'
  | 'sleeping'
  | 'working'
  | 'busy'
  | 'available';

export interface AvailabilityScheduleInput {
  id: string;
  blockType: AvailabilityBlockType;
  label: string;
  daysOfWeek: number[]; // 0=Sun..6=Sat
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  isActive: boolean;
}

export interface TimeOffInput {
  id: string;
  kind: TimeOffKind;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  hideWorkBlocks: boolean;
  pauseStreak: boolean;
  unavailableForInara: boolean;
  notes?: string;
}

export interface BusyIntervalInput {
  id: string;
  title: string;
  eventDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM or null for all-day
  endTime: string | null; // HH:MM or null
  isAllDay?: boolean;
  blocksInara: boolean;
  source?: 'recurring' | 'google' | 'event';
}

export interface UserAvailabilityEvaluation {
  status: UserAvailabilityStatus;
  alertsAllowed: boolean;
  label: string;
  detail: string;
  untilHhmm: string | null;
  untilDate: string | null;
  nextChangeLabel: string | null;
  activeBlockLabel: string | null;
  activeTimeOffTitle: string | null;
}

export const TIME_OFF_KIND_LABELS: Record<TimeOffKind, string> = {
  vacation_away: 'Viagem / Férias fora',
  day_off_home: 'Folga em casa',
  holiday: 'Feriado',
  medical: 'Atestado / Saúde',
};

export function getDefaultUnavailableForInara(kind: TimeOffKind): boolean {
  return kind === 'vacation_away' || kind === 'medical';
}

export function isValidHhmm(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [hh, mm] = value.split(':').map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export function parseHhmmToMinutes(hhmm: string): number {
  const [hh, mm] = hhmm.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 0;
  return hh * 60 + mm;
}

export function formatMinutesToHhmm(totalMinutes: number): string {
  const wrapped = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatShortBrDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

const DOW_ABBR_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function formatScheduleSummaryPt(schedule: {
  daysOfWeek: readonly number[];
  startTime: string;
  endTime: string;
}): string {
  const uniqueDays = [...new Set(schedule.daysOfWeek)]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);

  let dayLabel = 'Nenhum dia';
  if (uniqueDays.length === 7) {
    dayLabel = 'Todos os dias';
  } else if (
    uniqueDays.length === 5 &&
    uniqueDays[0] === 1 &&
    uniqueDays[1] === 2 &&
    uniqueDays[2] === 3 &&
    uniqueDays[3] === 4 &&
    uniqueDays[4] === 5
  ) {
    dayLabel = 'Seg a Sex';
  } else if (uniqueDays.length === 2 && uniqueDays[0] === 0 && uniqueDays[1] === 6) {
    dayLabel = 'Sáb e Dom';
  } else if (uniqueDays.length > 0) {
    dayLabel = uniqueDays.map((d) => DOW_ABBR_PT[d]).join(', ');
  }

  return `${dayLabel} · ${schedule.startTime} às ${schedule.endTime}`;
}

export function isTimeInScheduleForDate(
  schedule: AvailabilityScheduleInput,
  dateStr: string,
  nowMinutes: number,
  prevDateStr?: string
): { active: boolean; endHhmm: string } {
  if (!schedule.isActive) return { active: false, endHhmm: schedule.endTime };
  if (!isValidHhmm(schedule.startTime) || !isValidHhmm(schedule.endTime)) {
    return { active: false, endHhmm: schedule.endTime };
  }

  const startMin = parseHhmmToMinutes(schedule.startTime);
  const endMin = parseHhmmToMinutes(schedule.endTime);
  if (startMin === endMin) return { active: false, endHhmm: schedule.endTime };

  const todayWeekday = getWeekdayOfIsoDate(dateStr);

  if (startMin < endMin) {
    const active =
      schedule.daysOfWeek.includes(todayWeekday) &&
      nowMinutes >= startMin &&
      nowMinutes < endMin;
    return { active, endHhmm: schedule.endTime };
  }

  // Overnight block (e.g. 23:30 -> 07:00)
  if (schedule.daysOfWeek.includes(todayWeekday) && nowMinutes >= startMin) {
    return { active: true, endHhmm: schedule.endTime };
  }
  const prevDate = prevDateStr ?? addIsoDays(dateStr, -1);
  const prevWeekday = getWeekdayOfIsoDate(prevDate);
  if (schedule.daysOfWeek.includes(prevWeekday) && nowMinutes < endMin) {
    return { active: true, endHhmm: schedule.endTime };
  }

  return { active: false, endHhmm: schedule.endTime };
}

export function getActiveTimeOffForDate(
  dateStr: string,
  timeOff: TimeOffInput[]
): TimeOffInput[] {
  return timeOff.filter(
    (entry) => entry.startDate <= dateStr && dateStr <= entry.endDate
  );
}

export function isDateProtectedByTimeOff(
  dateStr: string,
  timeOff: TimeOffInput[]
): TimeOffInput | null {
  return (
    timeOff.find(
      (entry) =>
        entry.pauseStreak && entry.startDate <= dateStr && dateStr <= entry.endDate
    ) ?? null
  );
}

function getNextScheduleTransition(
  nowDate: string,
  nowMinutes: number,
  schedules: AvailabilityScheduleInput[],
  busyEvents: BusyIntervalInput[],
  hideWorkBlocks: boolean
): string | null {
  const todayWeekday = getWeekdayOfIsoDate(nowDate);
  const candidates: { minutes: number; label: string }[] = [];

  for (const sched of schedules) {
    if (!sched.isActive) continue;
    if (sched.blockType === 'work' && hideWorkBlocks) continue;
    if (!isValidHhmm(sched.startTime)) continue;
    if (!sched.daysOfWeek.includes(todayWeekday)) continue;
    const startMin = parseHhmmToMinutes(sched.startTime);
    if (startMin > nowMinutes) {
      candidates.push({
        minutes: startMin,
        label: `${sched.blockType === 'sleep' ? 'Sono' : sched.label} às ${sched.startTime}`,
      });
    }
  }

  for (const ev of busyEvents) {
    if (!ev.blocksInara || ev.eventDate !== nowDate) continue;
    if (ev.isAllDay || !ev.startTime || !isValidHhmm(ev.startTime)) continue;
    const startMin = parseHhmmToMinutes(ev.startTime);
    if (startMin > nowMinutes) {
      candidates.push({
        minutes: startMin,
        label: `${ev.title} às ${ev.startTime}`,
      });
    }
  }

  candidates.sort((a, b) => a.minutes - b.minutes);
  return candidates[0]?.label ?? null;
}

export function evaluateUserAvailability(input: {
  nowDate: string;
  nowHhmm: string;
  schedules: AvailabilityScheduleInput[];
  timeOff: TimeOffInput[];
  busyEvents: BusyIntervalInput[];
}): UserAvailabilityEvaluation {
  const nowMinutes = parseHhmmToMinutes(input.nowHhmm);
  const prevDate = addIsoDays(input.nowDate, -1);
  const activeTimeOffs = getActiveTimeOffForDate(input.nowDate, input.timeOff);
  const hideWorkBlocks = activeTimeOffs.some((entry) => entry.hideWorkBlocks);

  // 1. Away / Vacation / Medical time-off blocking Inara
  const awayEntry = activeTimeOffs.find((entry) => entry.unavailableForInara);
  if (awayEntry) {
    return {
      status: 'away',
      alertsAllowed: false,
      label: 'Ausente / Viagem',
      detail: `${awayEntry.title} até ${formatShortBrDate(awayEntry.endDate)}`,
      untilHhmm: null,
      untilDate: awayEntry.endDate,
      nextChangeLabel: `Retorno após ${formatShortBrDate(awayEntry.endDate)}`,
      activeBlockLabel: awayEntry.title,
      activeTimeOffTitle: awayEntry.title,
    };
  }

  // 2. Sleep schedule (supports overnight wrap)
  for (const sched of input.schedules) {
    if (sched.blockType !== 'sleep') continue;
    const match = isTimeInScheduleForDate(sched, input.nowDate, nowMinutes, prevDate);
    if (match.active) {
      return {
        status: 'sleeping',
        alertsAllowed: false,
        label: `Dormindo até ${match.endHhmm}`,
        detail: sched.label || 'Bloco de sono',
        untilHhmm: match.endHhmm,
        untilDate: null,
        nextChangeLabel: `Disponível às ${match.endHhmm}`,
        activeBlockLabel: sched.label || 'Sono',
        activeTimeOffTitle: null,
      };
    }
  }

  // 3. Work schedule (hidden when active time-off hides work blocks)
  if (!hideWorkBlocks) {
    for (const sched of input.schedules) {
      if (sched.blockType !== 'work') continue;
      const match = isTimeInScheduleForDate(sched, input.nowDate, nowMinutes, prevDate);
      if (match.active) {
        return {
          status: 'working',
          alertsAllowed: false,
          label: `No expediente até ${match.endHhmm}`,
          detail: sched.label || 'Expediente',
          untilHhmm: match.endHhmm,
          untilDate: null,
          nextChangeLabel: `Disponível às ${match.endHhmm}`,
          activeBlockLabel: sched.label || 'Expediente',
          activeTimeOffTitle: null,
        };
      }
    }
  }

  // 4. Busy calendar / Google events with blocks_inara = 1
  for (const ev of input.busyEvents) {
    if (!ev.blocksInara || ev.eventDate !== input.nowDate) continue;
    if (ev.isAllDay || !ev.startTime || !isValidHhmm(ev.startTime)) {
      return {
        status: 'busy',
        alertsAllowed: false,
        label: 'Ocupado hoje',
        detail: ev.title,
        untilHhmm: null,
        untilDate: input.nowDate,
        nextChangeLabel: null,
        activeBlockLabel: ev.title,
        activeTimeOffTitle: null,
      };
    }
    const startMin = parseHhmmToMinutes(ev.startTime);
    const endMin =
      ev.endTime && isValidHhmm(ev.endTime)
        ? parseHhmmToMinutes(ev.endTime)
        : Math.min(1440, startMin + 60);
    const endHhmm =
      ev.endTime && isValidHhmm(ev.endTime) ? ev.endTime : formatMinutesToHhmm(endMin);

    if (nowMinutes >= startMin && nowMinutes < endMin) {
      return {
        status: 'busy',
        alertsAllowed: false,
        label: `Ocupado até ${endHhmm}`,
        detail: ev.title,
        untilHhmm: endHhmm,
        untilDate: null,
        nextChangeLabel: `Disponível às ${endHhmm}`,
        activeBlockLabel: ev.title,
        activeTimeOffTitle: null,
      };
    }
  }

  // 5. Default — always available (including day_off_home; never a rest/leisure block)
  const dayOffHome = activeTimeOffs.find((entry) => !entry.unavailableForInara);
  const nextChangeLabel = getNextScheduleTransition(
    input.nowDate,
    nowMinutes,
    input.schedules,
    input.busyEvents,
    hideWorkBlocks
  );

  return {
    status: 'available',
    alertsAllowed: true,
    label: 'Disponível agora',
    detail: dayOffHome
      ? `${dayOffHome.title} (em casa — alertas liberados)`
      : 'Janela de alertas liberada',
    untilHhmm: null,
    untilDate: null,
    nextChangeLabel,
    activeBlockLabel: null,
    activeTimeOffTitle: dayOffHome?.title ?? null,
  };
}
