import { NextResponse } from 'next/server';
import {
  ADMIN_ACCOUNT_RESTRICTED_CODE,
  ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
  canAccessInaraResidentApi,
} from '@/core/auth/permissions';
import { requireAuth } from '@/core/auth/serverAuth';
import {
  getDefaultUnavailableForInara,
  isValidHhmm,
  type AvailabilityBlockType,
  type TimeOffKind,
} from '@/core/calendar/availabilityEngine';
import { isValidIsoDate } from '@/core/calendar/recurrence';
import {
  mapScheduleRow,
  mapTimeOffRow,
  type ScheduleRow,
  type TimeOffRow,
} from '@/core/db/calendarService';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_BLOCK_TYPES = new Set<string>(['sleep', 'work']);
const VALID_TIME_OFF_KINDS = new Set<string>(['vacation_away', 'day_off_home', 'holiday', 'medical']);

async function requireResident(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth;
  if (auth.user.role === 'admin') {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          ok: false,
          error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
          code: ADMIN_ACCOUNT_RESTRICTED_CODE,
        },
        { status: 403 }
      ),
    };
  }
  if (!canAccessInaraResidentApi(auth.user)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { ok: false, error: 'Acesso restrito ao morador da casa.' },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function GET(request: Request) {
  const auth = await requireResident(request);
  if (!auth.ok) return auth.response;

  const [schedRes, timeOffRes] = await Promise.all([
    auth.db
      .prepare(
        `SELECT id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at
           FROM user_availability_schedules
          WHERE user_id = ?
          ORDER BY block_type ASC, start_time ASC`
      )
      .bind(auth.user.id)
      .all<ScheduleRow>(),
    auth.db
      .prepare(
        `SELECT id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at
           FROM user_time_off
          WHERE user_id = ? AND deleted_at IS NULL
          ORDER BY start_date DESC`
      )
      .bind(auth.user.id)
      .all<TimeOffRow>(),
  ]);

  return NextResponse.json({
    ok: true,
    schedules: (schedRes.results ?? []).map(mapScheduleRow),
    timeOff: (timeOffRes.results ?? []).map(mapTimeOffRow),
  });
}

export async function POST(request: Request) {
  const auth = await requireResident(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const entryType = typeof body.entryType === 'string' ? body.entryType : 'schedule';
  const nowIso = new Date().toISOString();

  if (entryType === 'time_off') {
    const kindRaw = typeof body.kind === 'string' ? body.kind.trim() : 'vacation_away';
    if (!VALID_TIME_OFF_KINDS.has(kindRaw)) {
      return NextResponse.json({ ok: false, error: 'Tipo inválido.' }, { status: 400 });
    }
    const kind = kindRaw as TimeOffKind;
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 80)
        : 'Ausência';
    const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '';
    const endDate =
      typeof body.endDate === 'string' && body.endDate.trim() ? body.endDate.trim() : startDate;
    if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || startDate > endDate) {
      return NextResponse.json({ ok: false, error: 'Datas inválidas.' }, { status: 400 });
    }
    const unavailableForInara =
      typeof body.unavailableForInara === 'boolean'
        ? body.unavailableForInara
          ? 1
          : 0
        : getDefaultUnavailableForInara(kind)
        ? 1
        : 0;
    const id = createId('tof');

    await auth.db
      .prepare(
        `INSERT INTO user_time_off
           (id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, '', NULL, ?, ?)`
      )
      .bind(id, auth.user.id, kind, title, startDate, endDate, unavailableForInara, nowIso, nowIso)
      .run();

    return NextResponse.json({ ok: true, id }, { status: 201 });
  }

  const blockTypeRaw = typeof body.blockType === 'string' ? body.blockType.trim() : '';
  if (!VALID_BLOCK_TYPES.has(blockTypeRaw)) {
    return NextResponse.json(
      { ok: false, error: 'Informe sleep (Sono) ou work (Expediente).' },
      { status: 400 }
    );
  }
  const blockType = blockTypeRaw as AvailabilityBlockType;
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  if (!isValidHhmm(startTime) || !isValidHhmm(endTime) || startTime === endTime) {
    return NextResponse.json({ ok: false, error: 'Horários inválidos.' }, { status: 400 });
  }
  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : blockType === 'sleep'
      ? 'Sono'
      : 'Expediente';
  const days = Array.isArray(body.daysOfWeek)
    ? [...new Set(body.daysOfWeek.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort(
        (a, b) => a - b
      )
    : [1, 2, 3, 4, 5];
  const id = createId('avb');

  await auth.db
    .prepare(
      `INSERT INTO user_availability_schedules
         (id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      blockType,
      label,
      JSON.stringify(days.length > 0 ? days : [1, 2, 3, 4, 5]),
      startTime,
      endTime,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json({ ok: true, id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireResident(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const entryType = url.searchParams.get('entryType') ?? 'schedule';
  const id = url.searchParams.get('id') ?? '';
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Informe o id.' }, { status: 400 });
  }

  if (entryType === 'time_off') {
    await auth.db
      .prepare('UPDATE user_time_off SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .bind(new Date().toISOString(), new Date().toISOString(), id, auth.user.id)
      .run();
  } else {
    await auth.db
      .prepare('DELETE FROM user_availability_schedules WHERE id = ? AND user_id = ?')
      .bind(id, auth.user.id)
      .run();
  }

  return NextResponse.json({ ok: true });
}
