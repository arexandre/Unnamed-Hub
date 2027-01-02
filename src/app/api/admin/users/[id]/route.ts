import { NextResponse } from 'next/server';
import {
  canMutateD1AdminStatus,
  parseD1AuthRole,
  toUsersTableRole,
  type D1AuthRole,
} from '@/core/auth/d1AuthRules';
import { countActiveD1Admins, syncAuthUserToLegacyUsers } from '@/core/auth/d1Users';
import { hashPin, validatePinForRole } from '@/core/auth/pinHash';
import { mapDbUser, requireAuth } from '@/core/auth/serverAuth';
import type { AuthRole } from '@/core/auth/types';
import {
  loadSystemPolicies,
  loadUserAllowedModules,
  saveUserAllowedModules,
} from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

const VALID_LEGACY_ROLES = new Set<AuthRole>(['admin', 'full_user', 'restricted_resident']);

interface D1AuthRow {
  id: string;
  username: string;
  display_name: string;
  role: D1AuthRole;
  in_household: number;
  is_active: number;
}

interface JoinedD1UserRow extends D1AuthRow {
  created_at: string;
  updated_at: string;
  ai_enabled: number | null;
  ai_daily_limit: number | null;
}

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
    displayName?: unknown;
    role?: unknown;
    inHousehold?: unknown;
    isActive?: unknown;
    newPin?: unknown;
    aiEnabled?: unknown;
    aiDailyLimit?: unknown;
    allowedModules?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const d1Existing = await auth.db
    .prepare(
      `SELECT id, username, display_name, role, in_household, is_active
         FROM auth_users
        WHERE id = ?`
    )
    .bind(id)
    .first<D1AuthRow>();

  const nowIso = new Date().toISOString();

  if (d1Existing) {
    const parsedRole = body.role !== undefined ? parseD1AuthRole(body.role) : null;
    if (body.role !== undefined && !parsedRole) {
      return NextResponse.json({ ok: false, error: 'Cargo inválido.' }, { status: 400 });
    }

    const nextRole: D1AuthRole = parsedRole ?? d1Existing.role;
    const nextIsActive =
      typeof body.isActive === 'boolean' ? body.isActive : d1Existing.is_active === 1;
    const nextInHousehold =
      typeof body.inHousehold === 'boolean' ? body.inHousehold : d1Existing.in_household === 1;
    const nextDisplayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 60)
        : d1Existing.display_name;

    const activeAdminCount = await countActiveD1Admins(auth.db);
    const guard = canMutateD1AdminStatus({
      targetCurrentRole: d1Existing.role,
      targetCurrentlyActive: d1Existing.is_active === 1,
      activeD1AdminCount: activeAdminCount,
      operation: 'update',
      nextRole,
      nextIsActive,
    });
    if (!guard.allowed) {
      return NextResponse.json({ ok: false, error: guard.reason }, { status: 400 });
    }

    let newPinHash: string | null = null;
    if (typeof body.newPin === 'string' && body.newPin.trim().length > 0) {
      const cleanPin = body.newPin.trim();
      const policies = await loadSystemPolicies(auth.db);
      const pinRule = validatePinForRole(
        cleanPin,
        nextRole,
        nextRole === 'admin' ? policies.minPinAdmin : policies.minPinUser
      );
      if (!pinRule.valid) {
        return NextResponse.json(
          { ok: false, error: pinRule.reason ?? 'Novo PIN inválido.' },
          { status: 400 }
        );
      }
      newPinHash = await hashPin(cleanPin);
    }

    if (newPinHash) {
      await auth.db
        .prepare(
          `UPDATE auth_users
              SET display_name = ?, role = ?, in_household = ?, is_active = ?, pin_hash = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(nextDisplayName, nextRole, nextInHousehold ? 1 : 0, nextIsActive ? 1 : 0, newPinHash, nowIso, id)
        .run();
    } else {
      await auth.db
        .prepare(
          `UPDATE auth_users
              SET display_name = ?, role = ?, in_household = ?, is_active = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(nextDisplayName, nextRole, nextInHousehold ? 1 : 0, nextIsActive ? 1 : 0, nowIso, id)
        .run();
    }

    await syncAuthUserToLegacyUsers(auth.db, {
      id,
      username: d1Existing.username,
      displayName: nextDisplayName,
      role: nextRole,
      inHousehold: nextInHousehold,
      nowIso,
      forceSyncRoleAndHousehold: true,
    });

    if (Array.isArray(body.allowedModules)) {
      await saveUserAllowedModules(auth.db, id, body.allowedModules, auth.user.id);
    }

    if (typeof body.aiEnabled === 'boolean' || typeof body.aiDailyLimit === 'number') {
      const curLegacy = await auth.db
        .prepare('SELECT ai_enabled, ai_daily_limit FROM users WHERE id = ?')
        .bind(id)
        .first<{ ai_enabled: number; ai_daily_limit: number }>();
      const nextAiEnabled =
        typeof body.aiEnabled === 'boolean' ? (body.aiEnabled ? 1 : 0) : (curLegacy?.ai_enabled ?? 0);
      const nextAiLimit =
        typeof body.aiDailyLimit === 'number' && Number.isFinite(body.aiDailyLimit)
          ? Math.max(0, Math.min(500, Math.round(body.aiDailyLimit)))
          : (curLegacy?.ai_daily_limit ?? 0) > 0
          ? curLegacy!.ai_daily_limit
          : 25;
      await auth.db
        .prepare('UPDATE users SET ai_enabled = ?, ai_daily_limit = ?, updated_at = ? WHERE id = ?')
        .bind(nextAiEnabled, nextAiLimit, nowIso, id)
        .run();
    }

    const [updated, allowedModules] = await Promise.all([
      auth.db
        .prepare(
          `SELECT au.id, au.username, au.display_name, au.role, au.in_household, au.is_active,
                  au.created_at, au.updated_at, u.ai_enabled, u.ai_daily_limit
             FROM auth_users au
             LEFT JOIN users u ON u.id = au.id
            WHERE au.id = ?`
        )
        .bind(id)
        .first<JoinedD1UserRow>(),
      loadUserAllowedModules(auth.db, id),
    ]);

    return NextResponse.json({
      ok: true,
      d1User: updated
        ? {
            id: updated.id,
            username: updated.username,
            displayName: updated.display_name,
            role: updated.role,
            legacyRole: toUsersTableRole(updated.role),
            inHousehold: updated.in_household === 1,
            isActive: updated.is_active === 1,
            aiEnabled: (updated.ai_enabled ?? 0) === 1,
            aiDailyLimit: Number(updated.ai_daily_limit ?? 0),
            allowedModules,
            createdAt: updated.created_at,
            updatedAt: updated.updated_at,
            source: 'd1' as const,
          }
        : null,
    });
  }

  // Fallback for legacy env-backed user rows present only in `users`.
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
    typeof body.role === 'string' && VALID_LEGACY_ROLES.has(body.role as AuthRole)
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
    .bind(nextRole, nextHousehold, nextAiEnabled, nextAiLimit, nowIso, id)
    .run();

  if (Array.isArray(body.allowedModules)) {
    await saveUserAllowedModules(auth.db, id, body.allowedModules, auth.user.id);
  }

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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await auth.db
    .prepare('SELECT id, role, is_active FROM auth_users WHERE id = ?')
    .bind(id)
    .first<{ id: string; role: D1AuthRole; is_active: number }>();

  if (!existing) {
    return NextResponse.json(
      { ok: false, error: 'Usuário do banco não encontrado.' },
      { status: 404 }
    );
  }

  const activeAdminCount = await countActiveD1Admins(auth.db);
  const guard = canMutateD1AdminStatus({
    targetCurrentRole: existing.role,
    targetCurrentlyActive: existing.is_active === 1,
    activeD1AdminCount: activeAdminCount,
    operation: 'delete',
  });
  if (!guard.allowed) {
    return NextResponse.json({ ok: false, error: guard.reason }, { status: 400 });
  }

  await auth.db.prepare('DELETE FROM auth_users WHERE id = ?').bind(id).run();
  await auth.db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();

  return NextResponse.json({ ok: true });
}
