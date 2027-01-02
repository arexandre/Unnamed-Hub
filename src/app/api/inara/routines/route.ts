import { NextResponse } from 'next/server';
import { createId } from '@/core/id';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { listRoutines } from '@/core/inara/inaraRepo';

export const dynamic = 'force-dynamic';

const BUILTIN_KEYS = new Set([
  'bom_dia',
  'boa_noite',
  'ociosidade',
  'cobranca',
  'despensa_alertas',
  'garbage_collector',
]);

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const scheduleHhmm =
    typeof body?.scheduleHhmm === 'string' && /^\d{2}:\d{2}$/.test(body.scheduleHhmm)
      ? body.scheduleHhmm
      : null;

  if (!name || !scheduleHhmm) {
    return NextResponse.json(
      { ok: false, error: 'Nome e horário (HH:MM) são obrigatórios.' },
      { status: 400 }
    );
  }

  const days = Array.isArray(body?.daysOfWeek)
    ? body.daysOfWeek.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
    : [0, 1, 2, 3, 4, 5, 6];

  const routineKey =
    typeof body?.routineKey === 'string' && body.routineKey.startsWith('custom_')
      ? body.routineKey
      : `custom_${createId('rt').slice(0, 12)}`;

  const nowIso = new Date().toISOString();
  await auth.db
    .prepare(
      `INSERT INTO inara_routines
         (id, routine_key, name, schedule_hhmm, days_of_week_json, is_active, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(routine_key) DO UPDATE SET
         name = excluded.name,
         schedule_hhmm = excluded.schedule_hhmm,
         days_of_week_json = excluded.days_of_week_json,
         updated_at = excluded.updated_at`
    )
    .bind(
      createId('irt'),
      routineKey,
      name.slice(0, 120),
      scheduleHhmm,
      JSON.stringify(days.length > 0 ? days : [0, 1, 2, 3, 4, 5, 6]),
      nowIso
    )
    .run();

  const routines = await listRoutines(auth.db);
  return NextResponse.json({ ok: true, routines }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const key = typeof body?.routineKey === 'string' ? body.routineKey.trim() : '';
  if (!key) {
    return NextResponse.json({ ok: false, error: 'routineKey obrigatório.' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  if (typeof body?.isActive === 'boolean') {
    await auth.db
      .prepare(`UPDATE inara_routines SET is_active = ?, updated_at = ? WHERE routine_key = ?`)
      .bind(body.isActive ? 1 : 0, nowIso, key)
      .run();
  }

  const routines = await listRoutines(auth.db);
  return NextResponse.json({ ok: true, routines });
}

export async function DELETE(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const key = url.searchParams.get('key')?.trim() || '';
  if (!key || BUILTIN_KEYS.has(key)) {
    return NextResponse.json(
      { ok: false, error: 'Apenas rotinas customizadas podem ser removidas.' },
      { status: 400 }
    );
  }

  await auth.db.prepare(`DELETE FROM inara_routines WHERE routine_key = ?`).bind(key).run();
  const routines = await listRoutines(auth.db);
  return NextResponse.json({ ok: true, routines });
}
