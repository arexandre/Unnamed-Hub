import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import { isValidHhmm, type TimeWindow } from '@/core/timeWindows';
import type { ModuleId } from '@/core/types';

export const dynamic = 'force-dynamic';

interface TimeWindowRow {
  id: string;
  user_id: string;
  name: string;
  start_hhmm: string;
  end_hhmm: string;
  module_ids_json: string;
  sort_order: number;
  is_active: number;
}

function mapRow(row: TimeWindowRow): TimeWindow {
  let moduleIds: ModuleId[] = [];
  try {
    const parsed = JSON.parse(row.module_ids_json);
    if (Array.isArray(parsed)) moduleIds = parsed as ModuleId[];
  } catch {
    moduleIds = [];
  }
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    startHhmm: row.start_hhmm,
    endHhmm: row.end_hhmm,
    moduleIds,
    sortOrder: row.sort_order,
    isActive: row.is_active === 1,
  };
}

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, user_id, name, start_hhmm, end_hhmm, module_ids_json, sort_order, is_active
         FROM time_windows
        WHERE user_id = ?
        ORDER BY sort_order ASC, name ASC`
    )
    .bind(auth.user.id)
    .all<TimeWindowRow>();

  return NextResponse.json({
    ok: true,
    timeWindows: (res.results ?? []).map(mapRow),
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const startHhmm = typeof body.startHhmm === 'string' ? body.startHhmm.trim() : '';
  const endHhmm = typeof body.endHhmm === 'string' ? body.endHhmm.trim() : '';
  const moduleIds = Array.isArray(body.moduleIds)
    ? body.moduleIds.filter((v): v is string => typeof v === 'string')
    : [];

  if (!name || !isValidHhmm(startHhmm) || !isValidHhmm(endHhmm)) {
    return NextResponse.json(
      { ok: false, error: 'Informe nome e horários válidos no formato HH:MM.' },
      { status: 400 }
    );
  }

  const maxRow = await auth.db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as max_order FROM time_windows WHERE user_id = ?')
    .bind(auth.user.id)
    .first<{ max_order: number }>();

  const sortOrder = typeof body.sortOrder === 'number' ? body.sortOrder : (maxRow?.max_order ?? -1) + 1;
  const nowIso = new Date().toISOString();
  const id = createId('tw');

  await auth.db
    .prepare(
      `INSERT INTO time_windows
         (id, user_id, name, start_hhmm, end_hhmm, module_ids_json, sort_order, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      name,
      startHhmm,
      endHhmm,
      JSON.stringify(moduleIds),
      sortOrder,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      timeWindow: {
        id,
        userId: auth.user.id,
        name,
        startHhmm,
        endHhmm,
        moduleIds,
        sortOrder,
        isActive: true,
      },
    },
    { status: 201 }
  );
}
