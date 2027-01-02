import { NextResponse } from 'next/server';
import {
  normalizeUsername,
  parseD1AuthRole,
  toUsersTableRole,
  type D1AuthRole,
} from '@/core/auth/d1AuthRules';
import { countActiveD1Admins, syncAuthUserToLegacyUsers } from '@/core/auth/d1Users';
import { readAuthSecrets } from '@/core/auth/env';
import { hashPin, validatePinForRole } from '@/core/auth/pinHash';
import { DEFAULT_ALLOWED_MODULES, type PermissionModuleKey } from '@/core/auth/policies';
import { parseAuthUsersSecretDetailed } from '@/core/auth/secrets';
import { mapDbUser, requireAuth } from '@/core/auth/serverAuth';
import type { AuthRole } from '@/core/auth/types';
import {
  loadAllUserModulePermissions,
  loadSystemPolicies,
  saveUserAllowedModules,
} from '@/core/db/policiesService';
import { ensureUserSeeded } from '@/core/db/seedUser';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

interface JoinedD1UserRow {
  id: string;
  username: string;
  display_name: string;
  role: D1AuthRole;
  in_household: number;
  is_active: number;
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

function mapD1AdminUser(row: JoinedD1UserRow, allowedModules?: PermissionModuleKey[]) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    legacyRole: toUsersTableRole(row.role),
    inHousehold: row.in_household === 1,
    isActive: row.is_active === 1,
    aiEnabled: (row.ai_enabled ?? (row.role === 'admin' || row.role === 'user' ? 1 : 0)) === 1,
    aiDailyLimit: Number(
      row.ai_daily_limit ?? (row.role === 'admin' ? 50 : row.role === 'user' ? 25 : 0)
    ),
    allowedModules: allowedModules ?? [...DEFAULT_ALLOWED_MODULES],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    source: 'd1' as const,
  };
}

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const [d1Res, legacyRes, activeD1Admins, secrets, permsMap] = await Promise.all([
    auth.db
      .prepare(
        `SELECT au.id, au.username, au.display_name, au.role, au.in_household, au.is_active,
                au.created_at, au.updated_at, u.ai_enabled, u.ai_daily_limit
           FROM auth_users au
           LEFT JOIN users u ON u.id = au.id
          ORDER BY au.username ASC`
      )
      .all<JoinedD1UserRow>(),
    auth.db
      .prepare(
        `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
           FROM users
          ORDER BY username ASC`
      )
      .all<DbUserRow>(),
    countActiveD1Admins(auth.db),
    readAuthSecrets(),
    loadAllUserModulePermissions(auth.db),
  ]);

  const d1Users = (d1Res.results ?? []).map((row) =>
    mapD1AdminUser(row, permsMap[row.id])
  );
  const d1UsernameSet = new Set(d1Users.map((u) => u.username.toLowerCase()));

  const hasEnvSecret = Boolean(secrets.usersSecretRaw);
  const parsedEnv = secrets.usersSecretRaw
    ? parseAuthUsersSecretDetailed(secrets.usersSecretRaw)
    : null;

  const envUsers =
    parsedEnv && parsedEnv.ok
      ? parsedEnv.users.map((entry) => ({
          id: entry.id,
          username: entry.username,
          displayName: entry.displayName,
          role: entry.role,
          inHousehold: entry.inHousehold,
          source: 'env' as const,
          shadowedByD1: d1UsernameSet.has(entry.username.toLowerCase()),
        }))
      : [];

  return NextResponse.json({
    ok: true,
    d1Users,
    envUsers,
    users: (legacyRes.results ?? []).map((u) => ({
      ...mapDbUser(u),
      allowedModules: permsMap[u.id] ?? [...DEFAULT_ALLOWED_MODULES],
      authSource: d1UsernameSet.has(u.username.toLowerCase()) ? ('d1' as const) : ('env' as const),
    })),
    hasActiveD1Admin: activeD1Admins > 0,
    hasEnvSecret,
  });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  let body: {
    username?: unknown;
    displayName?: unknown;
    role?: unknown;
    inHousehold?: unknown;
    pin?: unknown;
    aiEnabled?: unknown;
    aiDailyLimit?: unknown;
    allowedModules?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const rawUsername = typeof body.username === 'string' ? body.username : '';
  const usernameCheck = normalizeUsername(rawUsername);
  if (!usernameCheck.ok) {
    return NextResponse.json({ ok: false, error: usernameCheck.error }, { status: 400 });
  }

  const displayName =
    typeof body.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 60)
      : usernameCheck.username;

  const role = parseD1AuthRole(body.role);
  if (!role) {
    return NextResponse.json(
      { ok: false, error: 'Cargo inválido. Use admin, user ou restricted_resident.' },
      { status: 400 }
    );
  }

  const inHousehold = body.inHousehold === true;
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  const policies = await loadSystemPolicies(auth.db);
  const pinRule = validatePinForRole(
    pin,
    role,
    role === 'admin' ? policies.minPinAdmin : policies.minPinUser
  );
  if (!pinRule.valid) {
    return NextResponse.json(
      { ok: false, error: pinRule.reason ?? 'PIN inválido.' },
      { status: 400 }
    );
  }

  const existing = await auth.db
    .prepare('SELECT id FROM auth_users WHERE username = ?')
    .bind(usernameCheck.username)
    .first<{ id: string }>();

  if (existing) {
    return NextResponse.json(
      { ok: false, error: 'Já existe um usuário com este nome no banco.' },
      { status: 409 }
    );
  }

  const id = createId('usr');
  const nowIso = new Date().toISOString();
  const pinHash = await hashPin(pin);

  await auth.db
    .prepare(
      `INSERT INTO auth_users
         (id, username, display_name, role, in_household, pin_hash, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(id, usernameCheck.username, displayName, role, inHousehold ? 1 : 0, pinHash, nowIso, nowIso)
    .run();

  await syncAuthUserToLegacyUsers(auth.db, {
    id,
    username: usernameCheck.username,
    displayName,
    role,
    inHousehold,
    nowIso,
    forceSyncRoleAndHousehold: true,
  });

  if (typeof body.aiEnabled === 'boolean' || typeof body.aiDailyLimit === 'number') {
    const nextAiEnabled =
      typeof body.aiEnabled === 'boolean'
        ? body.aiEnabled
          ? 1
          : 0
        : role === 'admin' || role === 'user'
        ? 1
        : 0;
    const nextAiLimit =
      typeof body.aiDailyLimit === 'number' && Number.isFinite(body.aiDailyLimit)
        ? Math.max(0, Math.min(500, Math.round(body.aiDailyLimit)))
        : role === 'admin'
        ? 50
        : 25;
    await auth.db
      .prepare('UPDATE users SET ai_enabled = ?, ai_daily_limit = ?, updated_at = ? WHERE id = ?')
      .bind(nextAiEnabled, nextAiLimit, nowIso, id)
      .run();
  }

  await ensureUserSeeded(auth.db, id);

  let savedModules: PermissionModuleKey[] = [...DEFAULT_ALLOWED_MODULES];
  if (role === 'user' && Array.isArray(body.allowedModules)) {
    savedModules = await saveUserAllowedModules(auth.db, id, body.allowedModules, auth.user.id);
  }

  const created = await auth.db
    .prepare(
      `SELECT au.id, au.username, au.display_name, au.role, au.in_household, au.is_active,
              au.created_at, au.updated_at, u.ai_enabled, u.ai_daily_limit
         FROM auth_users au
         LEFT JOIN users u ON u.id = au.id
        WHERE au.id = ?`
    )
    .bind(id)
    .first<JoinedD1UserRow>();

  return NextResponse.json(
    {
      ok: true,
      user: created ? mapD1AdminUser(created, savedModules) : null,
    },
    { status: 201 }
  );
}
