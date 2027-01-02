import {
  DEFAULT_ALLOWED_MODULES,
  DEFAULT_SYSTEM_POLICIES,
  normalizeAllowedModules,
  normalizeSystemPolicies,
  type PermissionModuleKey,
  type SystemPolicies,
} from '../auth/policies';
import type { D1Database } from './d1';

const SECURITY_POLICY_KEY = 'security_policies';

export async function loadSystemPolicies(db: D1Database): Promise<SystemPolicies> {
  try {
    const row = await db
      .prepare('SELECT value_json FROM system_policies WHERE key = ?')
      .bind(SECURITY_POLICY_KEY)
      .first<{ value_json: string }>();
    if (!row?.value_json) return { ...DEFAULT_SYSTEM_POLICIES };
    const parsed = JSON.parse(row.value_json);
    return normalizeSystemPolicies(parsed);
  } catch {
    return { ...DEFAULT_SYSTEM_POLICIES };
  }
}

export async function saveSystemPolicies(
  db: D1Database,
  raw: unknown,
  updatedByUserId: string
): Promise<SystemPolicies> {
  const normalized = normalizeSystemPolicies(raw);
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO system_policies (key, value_json, updated_by_user_id, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by_user_id = excluded.updated_by_user_id,
         updated_at = excluded.updated_at`
    )
    .bind(SECURITY_POLICY_KEY, JSON.stringify(normalized), updatedByUserId, nowIso)
    .run();
  return normalized;
}

export async function loadUserAllowedModules(
  db: D1Database,
  userId: string
): Promise<PermissionModuleKey[]> {
  try {
    const row = await db
      .prepare('SELECT allowed_modules_json FROM user_module_permissions WHERE user_id = ?')
      .bind(userId)
      .first<{ allowed_modules_json: string }>();
    if (!row?.allowed_modules_json) return [...DEFAULT_ALLOWED_MODULES];
    const parsed = JSON.parse(row.allowed_modules_json);
    return normalizeAllowedModules(parsed);
  } catch {
    return [...DEFAULT_ALLOWED_MODULES];
  }
}

export async function saveUserAllowedModules(
  db: D1Database,
  userId: string,
  rawModules: unknown,
  updatedByUserId: string
): Promise<PermissionModuleKey[]> {
  const normalized = normalizeAllowedModules(rawModules);
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO user_module_permissions (user_id, allowed_modules_json, updated_by_user_id, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         allowed_modules_json = excluded.allowed_modules_json,
         updated_by_user_id = excluded.updated_by_user_id,
         updated_at = excluded.updated_at`
    )
    .bind(userId, JSON.stringify(normalized), updatedByUserId, nowIso)
    .run();
  return normalized;
}

export async function loadAllUserModulePermissions(
  db: D1Database
): Promise<Record<string, PermissionModuleKey[]>> {
  const out: Record<string, PermissionModuleKey[]> = {};
  try {
    const res = await db
      .prepare('SELECT user_id, allowed_modules_json FROM user_module_permissions')
      .all<{ user_id: string; allowed_modules_json: string }>();
    for (const row of res.results ?? []) {
      try {
        out[row.user_id] = normalizeAllowedModules(JSON.parse(row.allowed_modules_json));
      } catch {
        out[row.user_id] = [...DEFAULT_ALLOWED_MODULES];
      }
    }
  } catch {
    // Table may not exist on older test DBs.
  }
  return out;
}
