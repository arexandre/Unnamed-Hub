import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { revertAvencaVitalityByHabitEvent } from '@/core/avenca/hubAdapter';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const existing = await auth.db
    .prepare('SELECT id, habit_event_id FROM avenca_logs WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .bind(id, auth.user.id)
    .first<{ id: string; habit_event_id: string | null }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Registro não encontrado.' }, { status: 404 });
  }

  await auth.db
    .prepare('UPDATE avenca_logs SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?')
    .bind(nowIso, nowIso, id, auth.user.id)
    .run();

  if (existing.habit_event_id) {
    await auth.db
      .prepare('UPDATE habit_events SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
      .bind(nowIso, existing.habit_event_id, auth.user.id)
      .run();
    await revertAvencaVitalityByHabitEvent(auth.db, auth.user.id, existing.habit_event_id, nowIso);
  }

  return NextResponse.json({ ok: true });
}
