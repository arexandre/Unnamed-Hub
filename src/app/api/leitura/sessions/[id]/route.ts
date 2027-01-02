import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { revertReadingSessionBook } from '@/core/db/habitEventHelper';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'leitura' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const existing = await db
    .prepare(
      `SELECT id, book_id, business_date, pages_read, habit_event_id
         FROM reading_sessions
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(id, user.id)
    .first<{
      id: string;
      book_id: string;
      business_date: string;
      pages_read: number;
      habit_event_id: string | null;
    }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Sessão não encontrada.' }, { status: 404 });
  }

  await db
    .prepare(
      `UPDATE reading_sessions SET deleted_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, id, user.id)
    .run();

  await revertReadingSessionBook(db, user.id, existing, nowIso);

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
