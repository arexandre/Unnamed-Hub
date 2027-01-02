import type { D1Database } from './d1';
import { createId } from '../id';
import {
  DEFAULT_STREAK_RULES,
  normalizeAllModuleRules,
  normalizeStreakRules,
  type AllModuleRules,
  type RuleModuleKey,
  type StreakRulesConfig,
} from '../rules/moduleRules';

interface StreakRuleRow {
  user_id: string;
  floor_points: number;
  ideal_points: number;
  require_mandatory_for_floor: number;
  bonus_shield_enabled: number;
  bonus_ideal_days_for_shield: number;
  max_shields: number;
  custom_reward_enabled: number;
  custom_reward_title: string;
  custom_reward_target_days: number;
  custom_reward_redeemed_count: number;
  updated_at: string;
}

interface ModuleRuleRow {
  module_key: RuleModuleKey;
  config_json: string;
}

export async function loadUserRules(
  db: D1Database,
  userId: string
): Promise<{
  streakRules: StreakRulesConfig;
  moduleRules: AllModuleRules;
}> {
  const [streakRow, modRes] = await Promise.all([
    db
      .prepare('SELECT * FROM user_streak_rules WHERE user_id = ?')
      .bind(userId)
      .first<StreakRuleRow>(),
    db
      .prepare('SELECT module_key, config_json FROM user_module_rules WHERE user_id = ?')
      .bind(userId)
      .all<ModuleRuleRow>(),
  ]);

  const streakRules = streakRow
    ? normalizeStreakRules(streakRow)
    : { ...DEFAULT_STREAK_RULES };

  const rawMap: Partial<Record<RuleModuleKey, unknown>> = {};
  for (const row of modRes.results ?? []) {
    try {
      rawMap[row.module_key] = JSON.parse(row.config_json);
    } catch {
      rawMap[row.module_key] = {};
    }
  }

  return {
    streakRules,
    moduleRules: normalizeAllModuleRules(rawMap),
  };
}

export async function saveUserStreakRules(
  db: D1Database,
  userId: string,
  partial: Partial<StreakRulesConfig>
): Promise<StreakRulesConfig> {
  const current = await db
    .prepare('SELECT * FROM user_streak_rules WHERE user_id = ?')
    .bind(userId)
    .first<StreakRuleRow>();
  const base = current ? normalizeStreakRules(current) : { ...DEFAULT_STREAK_RULES };
  const merged = normalizeStreakRules({
    ...base,
    ...partial,
    // Never allow client PATCH to reset/spoof redeemed count backwards silently.
    customRewardRedeemedCount: base.customRewardRedeemedCount,
  });
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO user_streak_rules
         (user_id, floor_points, ideal_points, require_mandatory_for_floor,
          bonus_shield_enabled, bonus_ideal_days_for_shield, max_shields,
          custom_reward_enabled, custom_reward_title, custom_reward_target_days,
          custom_reward_redeemed_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         floor_points = excluded.floor_points,
         ideal_points = excluded.ideal_points,
         require_mandatory_for_floor = excluded.require_mandatory_for_floor,
         bonus_shield_enabled = excluded.bonus_shield_enabled,
         bonus_ideal_days_for_shield = excluded.bonus_ideal_days_for_shield,
         max_shields = excluded.max_shields,
         custom_reward_enabled = excluded.custom_reward_enabled,
         custom_reward_title = excluded.custom_reward_title,
         custom_reward_target_days = excluded.custom_reward_target_days,
         updated_at = excluded.updated_at`
    )
    .bind(
      userId,
      merged.floorPoints,
      merged.idealPoints,
      merged.requireMandatoryForFloor ? 1 : 0,
      merged.bonusShieldEnabled ? 1 : 0,
      merged.bonusIdealDaysForShield,
      merged.maxShields,
      merged.customRewardEnabled ? 1 : 0,
      merged.customRewardTitle,
      merged.customRewardTargetDays,
      merged.customRewardRedeemedCount,
      nowIso
    )
    .run();

  return merged;
}

export async function saveUserModuleRule(
  db: D1Database,
  userId: string,
  moduleKey: RuleModuleKey,
  config: unknown
): Promise<AllModuleRules> {
  const normalized = normalizeAllModuleRules({ [moduleKey]: config });
  const chosen = normalized[moduleKey];
  const nowIso = new Date().toISOString();
  const id = createId('umr');

  await db
    .prepare(
      `INSERT INTO user_module_rules (id, user_id, module_key, config_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, module_key) DO UPDATE SET
         config_json = excluded.config_json,
         updated_at = excluded.updated_at`
    )
    .bind(id, userId, moduleKey, JSON.stringify(chosen), nowIso)
    .run();

  return (await loadUserRules(db, userId)).moduleRules;
}
