import { NextResponse } from 'next/server';
import { mapDbUser, requireAuth } from '@/core/auth/serverAuth';
import type { AuthRole } from '@/core/auth/types';

export const dynamic = 'force-dynamic';

const VALID_ROLES = new Set<AuthRole>(['admin', 'full_user', 'restricted_resident']);

interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  role: AuthRole;
  in_household: number;
  ai_enabled: number;
  ai_daily_limit: number;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: {
    role?: unknown;
    inHousehold?: unknown;
    aiEnabled?: unknown;
    aiDailyLimit?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
         FROM users
        WHERE id = ?`
    )
    .bind(id)
    .first<DbUserRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Usuário não encontrado.' }, { status: 404 });
  }

  const nextRole: AuthRole =
    typeof body.role === 'string' && VALID_ROLES.has(body.role as AuthRole)
      ? (body.role as AuthRole)
      : existing.role;
  const nextHousehold =
    typeof body.inHousehold === 'boolean' ? (body.inHousehold ? 1 : 0) : existing.in_household;
  const nextAiEnabled =
    typeof body.aiEnabled === 'boolean' ? (body.aiEnabled ? 1 : 0) : existing.ai_enabled;
  const nextAiLimit =
    typeof body.aiDailyLimit === 'number' && Number.isFinite(body.aiDailyLimit)
      ? Math.max(0, Math.min(500, Math.round(body.aiDailyLimit)))
      : existing.ai_daily_limit;

  await auth.db
    .prepare(
      `UPDATE users
          SET role = ?, in_household = ?, ai_enabled = ?, ai_daily_limit = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(nextRole, nextHousehold, nextAiEnabled, nextAiLimit, new Date().toISOString(), id)
    .run();

  const updated = await auth.db
    .prepare(
      `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
         FROM users
        WHERE id = ?`
    )
    .bind(id)
    .first<DbUserRow>();

  return NextResponse.json({ ok: true, user: updated ? mapDbUser(updated) : null });
}
