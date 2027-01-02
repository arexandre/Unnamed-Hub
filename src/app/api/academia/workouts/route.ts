import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { insertHabitEvent } from '@/core/db/habitEventHelper';
import { createId } from '@/core/id';
import type { WorkoutSlotKey } from '@/core/sprint2/academia';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_SLOTS = new Set<string>(['manha', 'tarde', 'noite', 'livre']);

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const splitLabel = typeof body.splitLabel === 'string' ? body.splitLabel.trim() : '';
  if (!splitLabel) {
    return NextResponse.json({ ok: false, error: 'Informe o foco do treino.' }, { status: 400 });
  }

  const sessionSlot: WorkoutSlotKey =
    typeof body.sessionSlot === 'string' && VALID_SLOTS.has(body.sessionSlot)
      ? (body.sessionSlot as WorkoutSlotKey)
      : 'livre';
  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(new Date());

  const durationNum =
    body.durationMin !== undefined && body.durationMin !== null && body.durationMin !== ''
      ? Math.round(Number(body.durationMin))
      : null;
  const durationMin =
    durationNum !== null && Number.isFinite(durationNum) && durationNum > 0
      ? Math.min(360, durationNum)
      : null;

  const cardioNum =
    body.cardioMin !== undefined && body.cardioMin !== null && body.cardioMin !== ''
      ? Math.round(Number(body.cardioMin))
      : null;
  const cardioMin =
    cardioNum !== null && Number.isFinite(cardioNum) && cardioNum > 0
      ? Math.min(240, cardioNum)
      : null;

  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
  const nowIso = new Date().toISOString();
  const id = createId('wk');

  const evt = await insertHabitEvent(db, {
    userId: user.id,
    moduleId: 'academia',
    actionType: 'treino',
    points: 3,
    logicalDate: businessDate,
    payload: {
      label: `Treino: ${splitLabel}`,
      workoutId: id,
      sessionSlot,
      splitLabel,
      durationMin,
      cardioMin,
    },
    createdAt: nowIso,
  });

  await db
    .prepare(
      `INSERT INTO gym_workouts
         (id, user_id, business_date, session_slot, split_label, duration_min, cardio_min, notes, habit_event_id, deleted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
    )
    .bind(
      id,
      user.id,
      businessDate,
      sessionSlot,
      splitLabel.slice(0, 80),
      durationMin,
      cardioMin,
      notes,
      evt.eventId,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      workout: {
        id,
        businessDate,
        sessionSlot,
        splitLabel: splitLabel.slice(0, 80),
        durationMin,
        cardioMin,
        notes,
        habitEventId: evt.eventId,
        createdAt: nowIso,
      },
      eventId: evt.eventId,
      clientEventId: evt.clientEventId,
    },
    { status: 201 }
  );
}
