import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { insertHabitEvent } from '@/core/db/habitEventHelper';
import { createId } from '@/core/id';
import { detectAvencaShift, type AvencaShift } from '@/core/sprint4/avenca';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    businessDate?: unknown;
    shift?: unknown;
    completedStepIds?: unknown;
    notes?: unknown;
    clientEventId?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(new Date());
  const shift: AvencaShift =
    body.shift === 'manha' || body.shift === 'noite' ? body.shift : detectAvencaShift(new Date());
  const completedStepIds = Array.isArray(body.completedStepIds)
    ? body.completedStepIds.filter((x): x is string => typeof x === 'string')
    : [];
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';
  const nowIso = new Date().toISOString();

  const existing = await auth.db
    .prepare(
      `SELECT id, habit_event_id, created_at
         FROM avenca_logs
        WHERE user_id = ? AND business_date = ? AND shift = ? AND deleted_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1`
    )
    .bind(auth.user.id, businessDate, shift)
    .first<{ id: string; habit_event_id: string | null; created_at: string }>();

  if (existing) {
    await auth.db
      .prepare(
        `UPDATE avenca_logs
            SET completed_step_ids_json = ?, notes = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(JSON.stringify(completedStepIds), notes, nowIso, existing.id, auth.user.id)
      .run();

    let clientEventId: string | null = null;
    if (existing.habit_event_id) {
      const evt = await auth.db
        .prepare('SELECT client_event_id FROM habit_events WHERE id = ?')
        .bind(existing.habit_event_id)
        .first<{ client_event_id: string }>();
      clientEventId = evt?.client_event_id ?? null;
    }

    return NextResponse.json({
      ok: true,
      log: {
        id: existing.id,
        businessDate,
        shift,
        completedStepIds,
        notes,
        habitEventId: existing.habit_event_id,
        createdAt: existing.created_at,
        updatedAt: nowIso,
      },
      eventId: existing.habit_event_id,
      clientEventId,
      deduplicated: true,
    });
  }

  const label = shift === 'manha' ? 'Avenca · Manhã' : 'Avenca · Noite';
  const evtResult = await insertHabitEvent(auth.db, {
    userId: auth.user.id,
    moduleId: 'avenca',
    actionType: shift === 'manha' ? 'rotina_manha' : 'rotina_noite',
    points: 2,
    logicalDate: businessDate,
    clientEventId: typeof body.clientEventId === 'string' ? body.clientEventId : undefined,
    payload: {
      label,
      shift,
      completedCount: completedStepIds.length,
    },
    createdAt: nowIso,
  });

  const id = createId('avl');
  await auth.db
    .prepare(
      `INSERT INTO avenca_logs
         (id, user_id, business_date, shift, completed_step_ids_json, notes, habit_event_id,
          deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      businessDate,
      shift,
      JSON.stringify(completedStepIds),
      notes,
      evtResult.eventId,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      log: {
        id,
        businessDate,
        shift,
        completedStepIds,
        notes,
        habitEventId: evtResult.eventId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      eventId: evtResult.eventId,
      clientEventId: evtResult.clientEventId,
      deduplicated: evtResult.deduplicated,
    },
    { status: 201 }
  );
}
