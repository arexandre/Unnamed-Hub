import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { isValidIsoDate } from '@/core/calendar/recurrence';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'calendario' });
  if (!auth.ok) return auth.response;

  let body: { itemId?: unknown; occurrenceDate?: unknown; status?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
  const occurrenceDate =
    typeof body.occurrenceDate === 'string' ? body.occurrenceDate.trim() : '';

  if (!itemId || !isValidIsoDate(occurrenceDate)) {
    return NextResponse.json(
      { ok: false, error: 'Informe itemId e occurrenceDate (YYYY-MM-DD).' },
      { status: 400 }
    );
  }

  const item = await auth.db
    .prepare('SELECT id FROM calendar_recurring_items WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(itemId, auth.user.id)
    .first<{ id: string }>();

  if (!item) {
    return NextResponse.json({ ok: false, error: 'Rotina não encontrada.' }, { status: 404 });
  }

  const existing = await auth.db
    .prepare('SELECT id, status FROM calendar_occurrence_logs WHERE item_id = ? AND occurrence_date = ?')
    .bind(itemId, occurrenceDate)
    .first<{ id: string; status: 'done' | 'skipped' }>();

  const requestedStatus =
    body.status === 'done' || body.status === 'skipped' || body.status === 'pending'
      ? body.status
      : existing?.status === 'done'
      ? 'pending'
      : 'done';

  if (requestedStatus === 'pending') {
    await auth.db
      .prepare('DELETE FROM calendar_occurrence_logs WHERE item_id = ? AND occurrence_date = ?')
      .bind(itemId, occurrenceDate)
      .run();
    return NextResponse.json({
      ok: true,
      itemId,
      occurrenceDate,
      occurrenceStatus: 'pending',
      completedAt: null,
    });
  }

  const nowIso = new Date().toISOString();
  const id = existing?.id ?? createId('occ');
  await auth.db
    .prepare(
      `INSERT INTO calendar_occurrence_logs (id, item_id, user_id, occurrence_date, status, completed_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id, occurrence_date) DO UPDATE SET
         status = excluded.status,
         completed_at = excluded.completed_at`
    )
    .bind(id, itemId, auth.user.id, occurrenceDate, requestedStatus, nowIso)
    .run();

  return NextResponse.json({
    ok: true,
    itemId,
    occurrenceDate,
    occurrenceStatus: requestedStatus,
    completedAt: nowIso,
  });
}
