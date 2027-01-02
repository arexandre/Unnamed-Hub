import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import {
  cascadeSoftDeleteByHabitEvent,
  revertInaraTaskByHabitEvent,
} from '@/core/db/habitEventHelper';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, { allowRestricted: true, blockAdmin: true });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  const existing =
    user.role === 'restricted_resident'
      ? await db
          .prepare(
            `SELECT id, user_id, scope
               FROM habit_events
              WHERE (id = ? OR client_event_id = ?)
                AND scope = 'household'
                AND user_id = ?
                AND deleted_at IS NULL
              LIMIT 1`
          )
          .bind(id, id, user.id)
          .first<{ id: string; user_id: string; scope: string }>()
      : await db
          .prepare(
            `SELECT id, user_id, scope
               FROM habit_events
              WHERE (id = ? OR client_event_id = ?)
                AND user_id = ?
                AND deleted_at IS NULL
              LIMIT 1`
          )
          .bind(id, id, user.id)
          .first<{ id: string; user_id: string; scope: string }>();

  if (!existing) {
    return NextResponse.json(
      { ok: false, error: 'Evento não encontrado ou já desfeito.' },
      { status: 404 }
    );
  }

  await db
    .prepare(
      `UPDATE habit_events
          SET deleted_at = ?
        WHERE id = ?
          AND user_id = ?
          AND deleted_at IS NULL`
    )
    .bind(nowIso, existing.id, user.id)
    .run();

  if (user.role === 'restricted_resident') {
    await revertInaraTaskByHabitEvent(db, existing.id, nowIso);
  } else {
    await cascadeSoftDeleteByHabitEvent(db, user.id, existing.id, nowIso);
  }

  return NextResponse.json({ ok: true, id: existing.id, deletedAt: nowIso });
}
