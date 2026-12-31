import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, layer, user_id, setting_key, value_json, locked_by_admin, updated_at
         FROM settings_entries
        WHERE layer IN ('admin_global', 'admin_user_override')
        ORDER BY layer ASC, setting_key ASC`
    )
    .all();

  return NextResponse.json({ ok: true, entries: res.results ?? [] });
}

export async function PUT(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  let body: {
    layer?: unknown;
    userId?: unknown;
    key?: unknown;
    value?: unknown;
    lockedByAdmin?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const layer =
    body.layer === 'admin_user_override' ? 'admin_user_override' : 'admin_global';
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  const userId =
    layer === 'admin_user_override' && typeof body.userId === 'string' && body.userId.trim()
      ? body.userId.trim()
      : null;
  const lockedByAdmin = body.lockedByAdmin === true ? 1 : 0;

  if (!key) {
    return NextResponse.json({ ok: false, error: 'key obrigatória.' }, { status: 400 });
  }
  if (layer === 'admin_user_override' && !userId) {
    return NextResponse.json(
      { ok: false, error: 'userId obrigatório para admin_user_override.' },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  await auth.db
    .prepare(
      `INSERT INTO settings_entries (id, layer, user_id, setting_key, value_json, locked_by_admin, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(layer, COALESCE(user_id, '__global__'), setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         locked_by_admin = excluded.locked_by_admin,
         updated_at = excluded.updated_at`
    )
    .bind(createId('set'), layer, userId, key, JSON.stringify(body.value), lockedByAdmin, nowIso)
    .run();

  return NextResponse.json({
    ok: true,
    entry: { layer, userId, key, value: body.value, lockedByAdmin: lockedByAdmin === 1, updatedAt: nowIso },
  });
}
