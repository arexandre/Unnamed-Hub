import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'academia' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const { id } = await context.params;

  const res = await db
    .prepare('DELETE FROM gym_body_metrics WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Medição não encontrada.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id });
}
