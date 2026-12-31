import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';
import { resolveUserSettings } from '@/core/settings/cascade';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  const resolved = await resolveUserSettings(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, ...resolved });
}

export async function PUT(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  let body: { key?: unknown; value?: unknown };
  try {
    body = (await request.json()) as { key?: unknown; value?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const key = typeof body.key === 'string' ? body.key.trim() : '';
  if (!key) {
    return NextResponse.json({ ok: false, error: 'setting key obrigatória.' }, { status: 400 });
  }

  const current = await resolveUserSettings(auth.db, auth.user.id);
  if (current.meta[key]?.lockedByAdmin && auth.user.role !== 'admin') {
    return NextResponse.json(
      { ok: false, error: 'Esta configuração está travada pelo administrador.' },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const valueJson = JSON.stringify(body.value);

  await auth.db
    .prepare(
      `INSERT INTO settings_entries (id, layer, user_id, setting_key, value_json, locked_by_admin, updated_at)
       VALUES (?, 'user_pref', ?, ?, ?, 0, ?)
       ON CONFLICT(layer, COALESCE(user_id, '__global__'), setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at = excluded.updated_at`
    )
    .bind(createId('set'), auth.user.id, key, valueJson, nowIso)
    .run();

  const updated = await resolveUserSettings(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, ...updated });
}
