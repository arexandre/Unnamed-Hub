import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'companero' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const existing = await db
    .prepare(
      `SELECT id, habit_event_id FROM nutrition_logs
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(id, user.id)
    .first<{ id: string; habit_event_id: string | null }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Registro não encontrado.' }, { status: 404 });
  }

  await db
    .prepare(
      `UPDATE nutrition_logs SET deleted_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, id, user.id)
    .run();

  if (existing.habit_event_id) {
    await db
      .prepare(
        `UPDATE habit_events SET deleted_at = ?
          WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
      )
      .bind(nowIso, existing.habit_event_id, user.id)
      .run();
  }

  return NextResponse.json({ ok: true, id, deletedAt: nowIso });
}
