import { getDefaultSettingsMap } from './catalog';
import type { D1Database } from '../db/d1';

export type SettingLayer = 'admin_global' | 'admin_user_override' | 'user_pref';

export interface SettingEntryRow {
  id: string;
  layer: SettingLayer;
  user_id: string | null;
  setting_key: string;
  value_json: string;
  locked_by_admin: number;
  updated_at: string;
}

export interface ResolvedSettingMeta {
  value: unknown;
  sourceLayer: SettingLayer | 'default';
  lockedByAdmin: boolean;
}

export interface ResolvedSettingsResult {
  values: Record<string, unknown>;
  meta: Record<string, ResolvedSettingMeta>;
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Resolves the 3-layer cascade:
 *   defaults -> admin_global -> admin_user_override -> user_pref
 * Any entry with `locked_by_admin = 1` in admin layers blocks lower `user_pref` overrides.
 */
export function mergeSettingsCascade(entries: SettingEntryRow[]): ResolvedSettingsResult {
  const defaults = getDefaultSettingsMap();
  const values: Record<string, unknown> = { ...defaults };
  const meta: Record<string, ResolvedSettingMeta> = {};

  for (const [key, value] of Object.entries(defaults)) {
    meta[key] = { value, sourceLayer: 'default', lockedByAdmin: false };
  }

  const globals = entries.filter((e) => e.layer === 'admin_global');
  const overrides = entries.filter((e) => e.layer === 'admin_user_override');
  const prefs = entries.filter((e) => e.layer === 'user_pref');

  for (const row of globals) {
    const val = safeJsonParse(row.value_json);
    values[row.setting_key] = val;
    meta[row.setting_key] = {
      value: val,
      sourceLayer: 'admin_global',
      lockedByAdmin: row.locked_by_admin === 1,
    };
  }

  for (const row of overrides) {
    const val = safeJsonParse(row.value_json);
    const prevLocked = meta[row.setting_key]?.lockedByAdmin ?? false;
    values[row.setting_key] = val;
    meta[row.setting_key] = {
      value: val,
      sourceLayer: 'admin_user_override',
      lockedByAdmin: row.locked_by_admin === 1 || prevLocked,
    };
  }

  for (const row of prefs) {
    if (meta[row.setting_key]?.lockedByAdmin) continue;
    const val = safeJsonParse(row.value_json);
    values[row.setting_key] = val;
    meta[row.setting_key] = {
      value: val,
      sourceLayer: 'user_pref',
      lockedByAdmin: false,
    };
  }

  return { values, meta };
}

export async function resolveUserSettings(
  db: D1Database,
  userId: string
): Promise<ResolvedSettingsResult> {
  const result = await db
    .prepare(
      `SELECT id, layer, user_id, setting_key, value_json, locked_by_admin, updated_at
         FROM settings_entries
        WHERE (layer = 'admin_global' AND user_id IS NULL)
           OR (layer IN ('admin_user_override', 'user_pref') AND user_id = ?)`
    )
    .bind(userId)
    .all<SettingEntryRow>();

  return mergeSettingsCascade(result.results ?? []);
}
