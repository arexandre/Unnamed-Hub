import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidHhmm, type AvailabilityBlockType } from '@/core/calendar/availabilityEngine';
import { mapScheduleRow, type ScheduleRow } from '@/core/db/calendarService';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_BLOCK_TYPES = new Set<string>(['sleep', 'work']);

function sanitizeDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [1, 2, 3, 4, 5];
  const seen = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 0 && n <= 6) seen.add(n);
  }
  return seen.size > 0 ? [...seen].sort((a, b) => a - b) : [1, 2, 3, 4, 5];
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at
         FROM user_availability_schedules
        WHERE user_id = ?
        ORDER BY block_type ASC, start_time ASC`
    )
    .bind(auth.user.id)
    .all<ScheduleRow>();

  return NextResponse.json({
    ok: true,
    schedules: (res.results ?? []).map(mapScheduleRow),
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: {
    blockType?: unknown;
    label?: unknown;
    daysOfWeek?: unknown;
    startTime?: unknown;
    endTime?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const blockTypeRaw = typeof body.blockType === 'string' ? body.blockType.trim() : '';
  if (!VALID_BLOCK_TYPES.has(blockTypeRaw)) {
    return NextResponse.json(
      { ok: false, error: 'Apenas blocos de Sono ou Expediente são permitidos.' },
      { status: 400 }
    );
  }
  const blockType = blockTypeRaw as AvailabilityBlockType;
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  if (!isValidHhmm(startTime) || !isValidHhmm(endTime) || startTime === endTime) {
    return NextResponse.json(
      { ok: false, error: 'Informe horários válidos (HH:MM) diferentes entre início e fim.' },
      { status: 400 }
    );
  }

  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : blockType === 'sleep'
      ? 'Sono'
      : 'Expediente';
  const days = sanitizeDays(body.daysOfWeek);
  const nowIso = new Date().toISOString();
  const id = createId('avb');

  await auth.db
    .prepare(
      `INSERT INTO user_availability_schedules
         (id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(id, auth.user.id, blockType, label, JSON.stringify(days), startTime, endTime, nowIso, nowIso)
    .run();

  return NextResponse.json(
    {
      ok: true,
      schedule: {
        id,
        blockType,
        label,
        daysOfWeek: days,
        startTime,
        endTime,
        isActive: true,
      },
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: {
    id?: unknown;
    label?: unknown;
    daysOfWeek?: unknown;
    startTime?: unknown;
    endTime?: unknown;
    isActive?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ ok: false, error: 'Informe o id do horário.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      `SELECT id, user_id, block_type, label, days_of_week_json, start_time, end_time, is_active, created_at, updated_at
         FROM user_availability_schedules
        WHERE id = ? AND user_id = ?`
    )
    .bind(id, auth.user.id)
    .first<ScheduleRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Horário não encontrado.' }, { status: 404 });
  }

  const current = mapScheduleRow(existing);
  const startTime =
    typeof body.startTime === 'string' && body.startTime.trim()
      ? body.startTime.trim()
      : current.startTime;
  const endTime =
    typeof body.endTime === 'string' && body.endTime.trim()
      ? body.endTime.trim()
      : current.endTime;

  if (!isValidHhmm(startTime) || !isValidHhmm(endTime) || startTime === endTime) {
    return NextResponse.json(
      { ok: false, error: 'Informe horários válidos (HH:MM) diferentes entre início e fim.' },
      { status: 400 }
    );
  }

  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : current.label;
  const days = body.daysOfWeek !== undefined ? sanitizeDays(body.daysOfWeek) : current.daysOfWeek;
  const isActive =
    typeof body.isActive === 'boolean' ? body.isActive : current.isActive;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE user_availability_schedules
          SET label = ?, days_of_week_json = ?, start_time = ?, end_time = ?, is_active = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      label,
      JSON.stringify(days),
      startTime,
      endTime,
      isActive ? 1 : 0,
      nowIso,
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    schedule: {
      id,
      blockType: current.blockType,
      label,
      daysOfWeek: days,
      startTime,
      endTime,
      isActive,
    },
  });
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
    return NextResponse.json({ ok: false, error: 'Informe o id do bloco.' }, { status: 400 });
  }

  await auth.db
    .prepare('DELETE FROM user_availability_schedules WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
