import type { D1Database } from '../db/d1';
import { toUsersTableRole, type D1AuthRole } from './d1AuthRules';

export interface AuthUserSyncInput {
  id: string;
  username: string;
  displayName: string;
  role: D1AuthRole;
  inHousehold: boolean;
  nowIso?: string;
  forceSyncRoleAndHousehold?: boolean;
}

export async function syncAuthUserToLegacyUsers(
  db: D1Database,
  input: AuthUserSyncInput
): Promise<void> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const legacyRole = toUsersTableRole(input.role);
  const inHouseholdInt = input.inHousehold ? 1 : 0;
  const defaultAiEnabled = input.role === 'admin' || input.role === 'user' ? 1 : 0;
  const defaultAiLimit = input.role === 'admin' ? 50 : input.role === 'user' ? 25 : 0;

  if (input.forceSyncRoleAndHousehold) {
    await db
      .prepare(
        `INSERT INTO users (id, username, display_name, role, in_household, ai_enabled, ai_daily_limit, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           username = excluded.username,
           display_name = excluded.display_name,
           role = excluded.role,
           in_household = excluded.in_household,
           ai_enabled = CASE
             WHEN users.ai_enabled = 0 AND users.ai_daily_limit = 0 AND excluded.role = 'full_user' THEN 1
             ELSE users.ai_enabled
           END,
           ai_daily_limit = CASE
             WHEN users.ai_enabled = 0 AND users.ai_daily_limit = 0 AND excluded.role = 'full_user' THEN 25
             ELSE users.ai_daily_limit
           END,
           updated_at = excluded.updated_at`
      )
      .bind(
        input.id,
        input.username,
        input.displayName,
        legacyRole,
        inHouseholdInt,
        defaultAiEnabled,
        defaultAiLimit,
        nowIso,
        nowIso
      )
      .run();
    return;
  }

  await db
    .prepare(
      `INSERT INTO users (id, username, display_name, role, in_household, ai_enabled, ai_daily_limit, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         username = excluded.username,
         display_name = excluded.display_name,
         ai_enabled = CASE
           WHEN users.ai_enabled = 0 AND users.ai_daily_limit = 0 AND users.role = 'full_user' THEN 1
           ELSE users.ai_enabled
         END,
         ai_daily_limit = CASE
           WHEN users.ai_enabled = 0 AND users.ai_daily_limit = 0 AND users.role = 'full_user' THEN 25
           ELSE users.ai_daily_limit
         END,
         updated_at = excluded.updated_at`
    )
    .bind(
      input.id,
      input.username,
      input.displayName,
      legacyRole,
      inHouseholdInt,
      defaultAiEnabled,
      defaultAiLimit,
      nowIso,
      nowIso
    )
    .run();
}

export async function countActiveD1Users(db: D1Database): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS total FROM auth_users WHERE is_active = 1')
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

export async function countActiveD1Admins(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS total FROM auth_users WHERE is_active = 1 AND role = 'admin'")
    .first<{ total: number }>();
  return Number(row?.total ?? 0);
}

export async function isD1UserActiveOrAbsent(db: D1Database, userId: string): Promise<{
  existsInD1: boolean;
  isActive: boolean;
}> {
  const row = await db
    .prepare('SELECT is_active FROM auth_users WHERE id = ?')
    .bind(userId)
    .first<{ is_active: number }>();
  if (!row) {
    return { existsInD1: false, isActive: true };
  }
  return { existsInD1: true, isActive: row.is_active === 1 };
}
