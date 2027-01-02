import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_SCOPES = new Set(['face', 'body', 'full']);
const VALID_TURNS = new Set(['morning', 'night', 'any']);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    name?: unknown;
    subtitle?: unknown;
    focus?: unknown;
    scope?: unknown;
    recommendedTurn?: unknown;
    productIds?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare('SELECT * FROM avenca_playlists WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<{
      id: string;
      name: string;
      subtitle: string;
      focus: string;
      scope: string;
      recommended_turn: string;
    }>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Playlist não encontrada.' }, { status: 404 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : existing.name;
  const subtitle =
    typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) : existing.subtitle;
  const focus =
    typeof body.focus === 'string' ? body.focus.trim().slice(0, 160) : existing.focus;
  const scope =
    typeof body.scope === 'string' && VALID_SCOPES.has(body.scope) ? body.scope : existing.scope;
  const recommendedTurn =
    typeof body.recommendedTurn === 'string' && VALID_TURNS.has(body.recommendedTurn)
      ? body.recommendedTurn
      : existing.recommended_turn;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE avenca_playlists
          SET name = ?, subtitle = ?, focus = ?, scope = ?, recommended_turn = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(name, subtitle, focus, scope, recommendedTurn, nowIso, id, auth.user.id)
    .run();

  if (Array.isArray(body.productIds)) {
    const productIds = Array.from(
      new Set(body.productIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))
    );
    await auth.db
      .prepare('DELETE FROM avenca_playlist_products WHERE playlist_id = ? AND user_id = ?')
      .bind(id, auth.user.id)
      .run();

    if (productIds.length > 0) {
      await auth.db.batch(
        productIds.map((pid, idx) =>
          auth.db
            .prepare(
              `INSERT OR IGNORE INTO avenca_playlist_products
                 (id, playlist_id, product_id, user_id, step_order, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`
            )
            .bind(createId('avpp'), id, pid, auth.user.id, idx, nowIso)
        )
      );
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `UPDATE avenca_profiles
          SET active_playlist_id = NULL, updated_at = ?
        WHERE user_id = ? AND active_playlist_id = ?`
    )
    .bind(nowIso, auth.user.id, id)
    .run();

  await auth.db
    .prepare('DELETE FROM avenca_playlist_products WHERE playlist_id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  await auth.db
    .prepare('DELETE FROM avenca_playlists WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  return NextResponse.json({ ok: true });
}
