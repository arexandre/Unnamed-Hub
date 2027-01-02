CREATE TABLE IF NOT EXISTS user_streak_rules (
  user_id TEXT PRIMARY KEY,
  floor_points INTEGER NOT NULL DEFAULT 3,
  ideal_points INTEGER NOT NULL DEFAULT 7,
  require_mandatory_for_floor INTEGER NOT NULL DEFAULT 1,
  bonus_shield_enabled INTEGER NOT NULL DEFAULT 1,
  bonus_ideal_days_for_shield INTEGER NOT NULL DEFAULT 5,
  max_shields INTEGER NOT NULL DEFAULT 3,
  custom_reward_enabled INTEGER NOT NULL DEFAULT 0,
  custom_reward_title TEXT NOT NULL DEFAULT '',
  custom_reward_target_days INTEGER NOT NULL DEFAULT 7,
  custom_reward_redeemed_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_module_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  module_key TEXT NOT NULL CHECK (module_key IN ('academia', 'avenca', 'companero', 'leitura', 'inara')),
  config_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_module_rules_unique
  ON user_module_rules (user_id, module_key);
