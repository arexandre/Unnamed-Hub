import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['pending', 'accepted', 'adjusted', 'rejected']);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { status?: unknown; title?: unknown; description?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; title?: unknown; description?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const status = typeof body.status === 'string' ? body.status.trim() : '';
  if (!VALID_STATUSES.has(status)) {
    return NextResponse.json({ ok: false, error: 'Status inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT id, title, description FROM ai_suggestions WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<{ id: string; title: string; description: string }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Sugestão não encontrada.' }, { status: 404 });
  }

  const nextTitle =
    typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
  const nextDescription =
    typeof body.description === 'string' ? body.description.trim() : existing.description;
  const resolvedAt = status === 'pending' ? null : new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE ai_suggestions
          SET status = ?, title = ?, description = ?, resolved_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(status, nextTitle, nextDescription, resolvedAt, id, auth.user.id)
    .run();

  return NextResponse.json({
    ok: true,
    suggestion: { id, status, title: nextTitle, description: nextDescription, resolvedAt },
  });
}
