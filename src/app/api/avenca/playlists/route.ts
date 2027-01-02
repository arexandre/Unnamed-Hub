import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadUserPlaylists } from '@/core/avenca/d1Store';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_SCOPES = new Set(['face', 'body', 'full']);
const VALID_TURNS = new Set(['morning', 'night', 'any']);

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const playlists = await loadUserPlaylists(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, playlists });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    name?: unknown;
    subtitle?: unknown;
    focus?: unknown;
    scope?: unknown;
    recommendedTurn?: unknown;
    productIds?: unknown;
    activateNow?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  if (!name) {
    return NextResponse.json({ ok: false, error: 'Informe o nome da playlist.' }, { status: 400 });
  }

  const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) : '';
  const focus = typeof body.focus === 'string' ? body.focus.trim().slice(0, 160) : '';
  const scope =
    typeof body.scope === 'string' && VALID_SCOPES.has(body.scope) ? body.scope : 'face';
  const recommendedTurn =
    typeof body.recommendedTurn === 'string' && VALID_TURNS.has(body.recommendedTurn)
      ? body.recommendedTurn
      : 'any';
  const productIds = Array.isArray(body.productIds)
    ? Array.from(new Set(body.productIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)))
    : [];

  const id = createId('avpl');
  const slug =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || id;
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO avenca_playlists
         (id, user_id, slug, name, subtitle, focus, scope, recommended_turn, is_system_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(id, auth.user.id, slug, name, subtitle, focus, scope, recommendedTurn, nowIso, nowIso)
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

  if (body.activateNow === true) {
    await auth.db
      .prepare(
        `INSERT INTO avenca_profiles (user_id, active_playlist_id, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           active_playlist_id = excluded.active_playlist_id,
           updated_at = excluded.updated_at`
      )
      .bind(auth.user.id, id, nowIso)
      .run();
  }

  return NextResponse.json(
    {
      ok: true,
      playlist: {
        id,
        userId: auth.user.id,
        slug,
        name,
        subtitle,
        focus,
        scope,
        recommendedTurn,
        isSystemDefault: false,
        productIds,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    },
    { status: 201 }
  );
}
