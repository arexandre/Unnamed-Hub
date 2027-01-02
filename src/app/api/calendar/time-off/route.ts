import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  getDefaultUnavailableForInara,
  type TimeOffKind,
} from '@/core/calendar/availabilityEngine';
import { isValidIsoDate } from '@/core/calendar/recurrence';
import { mapTimeOffRow, type TimeOffRow } from '@/core/db/calendarService';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_KINDS = new Set<string>(['vacation_away', 'day_off_home', 'holiday', 'medical']);

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at
         FROM user_time_off
        WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY start_date DESC`
    )
    .bind(auth.user.id)
    .all<TimeOffRow>();

  return NextResponse.json({
    ok: true,
    timeOff: (res.results ?? []).map(mapTimeOffRow),
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: {
    kind?: unknown;
    title?: unknown;
    startDate?: unknown;
    endDate?: unknown;
    hideWorkBlocks?: unknown;
    pauseStreak?: unknown;
    unavailableForInara?: unknown;
    notes?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const kindRaw = typeof body.kind === 'string' ? body.kind.trim() : '';
  if (!VALID_KINDS.has(kindRaw)) {
    return NextResponse.json({ ok: false, error: 'Tipo de período inválido.' }, { status: 400 });
  }
  const kind = kindRaw as TimeOffKind;
  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 80)
      : 'Período';
  const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '';
  const endDate =
    typeof body.endDate === 'string' && body.endDate.trim() ? body.endDate.trim() : startDate;

  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate) || startDate > endDate) {
    return NextResponse.json(
      { ok: false, error: 'Datas inválidas (use YYYY-MM-DD com início <= fim).' },
      { status: 400 }
    );
  }

  const hideWorkBlocks = body.hideWorkBlocks === false ? 0 : 1;
  const pauseStreak = body.pauseStreak === true ? 1 : 0;
  const unavailableForInara =
    typeof body.unavailableForInara === 'boolean'
      ? body.unavailableForInara
        ? 1
        : 0
      : getDefaultUnavailableForInara(kind)
      ? 1
      : 0;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';
  const nowIso = new Date().toISOString();
  const id = createId('tof');

  await auth.db
    .prepare(
      `INSERT INTO user_time_off
         (id, user_id, kind, title, start_date, end_date, hide_work_blocks, pause_streak, unavailable_for_inara, notes, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      kind,
      title,
      startDate,
      endDate,
      hideWorkBlocks,
      pauseStreak,
      unavailableForInara,
      notes,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      entry: {
        id,
        kind,
        title,
        startDate,
        endDate,
        hideWorkBlocks: hideWorkBlocks === 1,
        pauseStreak: pauseStreak === 1,
        unavailableForInara: unavailableForInara === 1,
        notes,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  let id = url.searchParams.get('id') ?? '';
  if (!id) {
    try {
      const body = (await request.json()) as { id?: unknown };
      if (typeof body.id === 'string') id = body.id.trim();
    } catch {
      // ignore
    }
  }
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Informe o id do registro.' }, { status: 400 });
  }

  await auth.db
    .prepare('UPDATE user_time_off SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .bind(new Date().toISOString(), new Date().toISOString(), id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
