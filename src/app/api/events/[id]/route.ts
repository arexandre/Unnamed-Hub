import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const res =
    user.role === 'restricted_resident'
      ? await db
          .prepare(
            `UPDATE habit_events
                SET deleted_at = ?
              WHERE (id = ? OR client_event_id = ?)
                AND scope = 'household'
                AND user_id = ?
                AND deleted_at IS NULL`
          )
          .bind(nowIso, id, id, user.id)
          .run()
      : await db
          .prepare(
            `UPDATE habit_events
                SET deleted_at = ?
              WHERE (id = ? OR client_event_id = ?)
                AND user_id = ?
                AND deleted_at IS NULL`
          )
          .bind(nowIso, id, id, user.id)
          .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json(
      { ok: false, error: 'Evento não encontrado ou já desfeito.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, id, deletedAt: nowIso });
}
