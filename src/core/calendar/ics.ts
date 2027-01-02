import { addIsoDays, formatDateParts } from './recurrence';

export interface IcsExportEvent {
  uid: string;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  startTime?: string | null; // HH:MM
  endTime?: string | null; // HH:MM
}

export interface ParsedIcsEvent {
  externalUid: string;
  title: string;
  eventDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  isAllDay: boolean;
}

function isPrivateOrLocalIpv4(hostname: string): boolean {
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]'
  ) {
    return true;
  }

  // IPv6 bracketed literal
  if (host.startsWith('[') && host.endsWith(']')) {
    const inner = host.slice(1, -1);
    if (
      inner === '::1' ||
      inner === '::' ||
      inner.startsWith('fc') ||
      inner.startsWith('fd') ||
      inner.startsWith('fe80') ||
      inner.startsWith('::ffff:127.') ||
      inner.startsWith('::ffff:10.') ||
      inner.startsWith('::ffff:192.168.') ||
      inner.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  if (isPrivateOrLocalIpv4(host)) return true;
  // Block single-label hosts (no dot) to avoid internal DNS targets
  if (!host.includes('.')) return true;

  return false;
}

export function validateExternalIcsUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Informe uma URL HTTPS válida.' };
  }
  if (trimmed.length > 1000) {
    return { ok: false, error: 'URL longa demais.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Formato de URL inválido.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Apenas URLs HTTPS são permitidas para sincronização.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs com credenciais embutidas não são permitidas.' };
  }

  if (parsed.port && parsed.port !== '443') {
    return { ok: false, error: 'Apenas a porta padrão HTTPS (443) é permitida.' };
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return { ok: false, error: 'Endereço interno ou privado bloqueado por segurança.' };
  }

  return { ok: true, url: parsed.toString() };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function toCompactTime(hhmm: string): string {
  return `${hhmm.replace(':', '')}00`;
}

function addOneHourHhmm(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const nextH = (h + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateIcsCalendar(
  events: IcsExportEvent[],
  calendarName = 'Unnamed Hub',
  nowIso = new Date().toISOString()
): string {
  const dtStamp = nowIso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Unnamed Hub//Super Calendar//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:America/Sao_Paulo',
  ];

  for (const ev of events) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(ev.uid)}`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (ev.startTime && /^\d{2}:\d{2}$/.test(ev.startTime)) {
      const startCompact = `${toCompactDate(ev.date)}T${toCompactTime(ev.startTime)}`;
      const endHhmm =
        ev.endTime && /^\d{2}:\d{2}$/.test(ev.endTime)
          ? ev.endTime
          : addOneHourHhmm(ev.startTime);
      const endDate = endHhmm < ev.startTime ? addIsoDays(ev.date, 1) : ev.date;
      const endCompact = `${toCompactDate(endDate)}T${toCompactTime(endHhmm)}`;
      lines.push(`DTSTART;TZID=America/Sao_Paulo:${startCompact}`);
      lines.push(`DTEND;TZID=America/Sao_Paulo:${endCompact}`);
    } else {
      const nextDay = addIsoDays(ev.date, 1);
      lines.push(`DTSTART;VALUE=DATE:${toCompactDate(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${toCompactDate(nextDay)}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description && ev.description.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description.trim())}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

function parseIcsDateTimeValue(
  rawValue: string,
  params: string
): { date: string; time: string | null; isAllDay: boolean } | null {
  const val = rawValue.trim();
  const isDateOnly =
    /VALUE=DATE(?![A-Z-])/i.test(params) || /^\d{8}$/.test(val);

  if (isDateOnly) {
    const match = val.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!match) return null;
    return {
      date: `${match[1]}-${match[2]}-${match[3]}`,
      time: null,
      isAllDay: true,
    };
  }

  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/i);
  if (!dtMatch) return null;
  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const isUtc = dtMatch[7]?.toUpperCase() === 'Z';

  if (isUtc) {
    // Convert UTC to America/Sao_Paulo (UTC-3)
    const dt = new Date(Date.UTC(year, month - 1, day, hour - 3, minute, 0));
    return {
      date: formatDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()),
      time: `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`,
      isAllDay: false,
    };
  }

  return {
    date: formatDateParts(year, month, day),
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    isAllDay: false,
  };
}

export function parseIcsEvents(
  icsText: string,
  options?: { fromDate?: string; toDate?: string }
): ParsedIcsEvent[] {
  if (!icsText || typeof icsText !== 'string') return [];

  // RFC 5545 line unfolding
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let uid = '';
  let summary = '';
  let status = '';
  let dtStart: { date: string; time: string | null; isAllDay: boolean } | null = null;
  let dtEnd: { date: string; time: string | null; isAllDay: boolean } | null = null;

  const reset = () => {
    uid = '';
    summary = '';
    status = '';
    dtStart = null;
    dtEnd = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      reset();
      continue;
    }

    if (trimmed === 'END:VEVENT') {
      if (inEvent && dtStart && summary && status.toUpperCase() !== 'CANCELLED') {
        const withinFrom = !options?.fromDate || dtStart.date >= options.fromDate;
        const withinTo = !options?.toDate || dtStart.date <= options.toDate;
        if (withinFrom && withinTo) {
          events.push({
            externalUid: uid || `${dtStart.date}-${dtStart.time ?? 'all'}-${summary}`,
            title: summary,
            eventDate: dtStart.date,
            startTime: dtStart.time,
            endTime: dtEnd && !dtEnd.isAllDay ? dtEnd.time : null,
            isAllDay: dtStart.isAllDay,
          });
        }
      }
      inEvent = false;
      reset();
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const left = trimmed.slice(0, colonIdx);
    const value = trimmed.slice(colonIdx + 1);
    const semiIdx = left.indexOf(';');
    const propName = (semiIdx === -1 ? left : left.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? '' : left.slice(semiIdx + 1);

    if (propName === 'UID') {
      uid = unescapeIcsText(value).trim();
    } else if (propName === 'SUMMARY') {
      summary = unescapeIcsText(value).trim();
    } else if (propName === 'STATUS') {
      status = value.trim();
    } else if (propName === 'DTSTART') {
      dtStart = parseIcsDateTimeValue(value, params);
    } else if (propName === 'DTEND') {
      dtEnd = parseIcsDateTimeValue(value, params);
    }
  }

  return events;
}

export function buildGoogleCalendarTemplateUrl(input: {
  title: string;
  date: string; // YYYY-MM-DD
  startTime?: string | null;
  endTime?: string | null;
  details?: string;
}): string {
  const params = new URLSearchParams();
  params.set('action', 'TEMPLATE');
  params.set('text', input.title);
  params.set('ctz', 'America/Sao_Paulo');

  if (input.startTime && /^\d{2}:\d{2}$/.test(input.startTime)) {
    const endHhmm =
      input.endTime && /^\d{2}:\d{2}$/.test(input.endTime)
        ? input.endTime
        : addOneHourHhmm(input.startTime);
    const endDate = endHhmm < input.startTime ? addIsoDays(input.date, 1) : input.date;
    params.set(
      'dates',
      `${toCompactDate(input.date)}T${toCompactTime(input.startTime)}/${toCompactDate(endDate)}T${toCompactTime(endHhmm)}`
    );
  } else {
    const nextDay = addIsoDays(input.date, 1);
    params.set('dates', `${toCompactDate(input.date)}/${toCompactDate(nextDay)}`);
  }

  if (input.details && input.details.trim()) {
    params.set('details', input.details.trim());
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
