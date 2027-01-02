import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { insertHabitEvent } from '@/core/db/habitEventHelper';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  let body: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const businessDate =
    typeof body.businessDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.businessDate)
      ? body.businessDate
      : getLogicalDate(new Date());

  const existing = await db
    .prepare(
      `SELECT id, client_event_id FROM habit_events
        WHERE user_id = ?
          AND module_id = 'academia'
          AND action_type = 'creatina'
          AND logical_date = ?
          AND deleted_at IS NULL
        LIMIT 1`
    )
    .bind(user.id, businessDate)
    .first<{ id: string; client_event_id: string }>();

  if (existing) {
    return NextResponse.json({
      ok: true,
      deduplicated: true,
      businessDate,
      eventId: existing.id,
      clientEventId: existing.client_event_id,
    });
  }

  const inserted = await insertHabitEvent(db, {
    userId: user.id,
    moduleId: 'academia',
    actionType: 'creatina',
    points: 1,
    logicalDate: businessDate,
    clientEventId:
      typeof body.clientEventId === 'string' && body.clientEventId.trim()
        ? body.clientEventId.trim()
        : undefined,
    payload: { label: 'Creatina' },
  });

  return NextResponse.json(
    {
      ok: true,
      deduplicated: inserted.deduplicated,
      businessDate,
      eventId: inserted.eventId,
      clientEventId: inserted.clientEventId,
    },
    { status: inserted.deduplicated ? 200 : 201 }
  );
}

export async function DELETE(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const url = new URL(request.url);
  const dateParam = url.searchParams.get('date');
  const businessDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLogicalDate(new Date());
  const nowIso = new Date().toISOString();

  const res = await db
    .prepare(
      `UPDATE habit_events
          SET deleted_at = ?
        WHERE user_id = ?
          AND module_id = 'academia'
          AND action_type = 'creatina'
          AND logical_date = ?
          AND deleted_at IS NULL`
    )
    .bind(nowIso, user.id, businessDate)
    .run();

  return NextResponse.json({
    ok: true,
    businessDate,
    removed: (res.meta.changes ?? 0) > 0,
  });
}
