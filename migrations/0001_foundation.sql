-- Sprint 1: Fundação Real — Cloudflare D1 Schema
-- Multi-usuário com escopo explícito ('user' | 'household' | 'global')
-- Nunca armazenar PINs ou senhas neste banco (credenciais ficam apenas em Secrets).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'full_user', 'restricted_resident')),
  in_household INTEGER NOT NULL DEFAULT 0,
  ai_enabled INTEGER NOT NULL DEFAULT 0,
  ai_daily_limit INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_lockouts (
  username TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  locked_until TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (username, ip_hash)
);

CREATE INDEX IF NOT EXISTS idx_auth_lockouts_locked_until
  ON auth_lockouts (locked_until);

CREATE TABLE IF NOT EXISTS settings_entries (
  id TEXT PRIMARY KEY,
  layer TEXT NOT NULL CHECK (layer IN ('admin_global', 'admin_user_override', 'user_pref')),
  user_id TEXT,
  setting_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  locked_by_admin INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_unique_scope
  ON settings_entries (layer, COALESCE(user_id, '__global__'), setting_key);

CREATE INDEX IF NOT EXISTS idx_settings_user_key
  ON settings_entries (user_id, setting_key);

CREATE TABLE IF NOT EXISTS time_windows (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  start_hhmm TEXT NOT NULL,
  end_hhmm TEXT NOT NULL,
  module_ids_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_time_windows_user_sort
  ON time_windows (user_id, sort_order);

CREATE TABLE IF NOT EXISTS habit_events (
  id TEXT PRIMARY KEY,
  client_event_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'user' CHECK (scope IN ('user', 'household', 'global')),
  module_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}',
  logical_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_habit_events_user_date
  ON habit_events (user_id, logical_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_habit_events_scope_date
  ON habit_events (scope, logical_date, deleted_at);

CREATE TABLE IF NOT EXISTS daily_signals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  logical_date TEXT NOT NULL,
  signal_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  source_module TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, logical_date, signal_key)
);

CREATE TABLE IF NOT EXISTS ai_memory_docs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  sector_key TEXT NOT NULL,
  title TEXT NOT NULL,
  tone_override TEXT NOT NULL DEFAULT '',
  content_md TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, sector_key)
);

CREATE TABLE IF NOT EXISTS ai_scheduled_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (
    action_type IN ('nightly_digest', 'weekly_review', 'auto_achievements_check', 'email_digest')
  ),
  schedule_hhmm TEXT NOT NULL,
  days_of_week_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  enabled INTEGER NOT NULL DEFAULT 1,
  trigger_on_all_completed INTEGER NOT NULL DEFAULT 0,
  last_run_at TEXT,
  next_run_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_due
  ON ai_scheduled_jobs (enabled, next_run_at);

CREATE TABLE IF NOT EXISTS ai_suggestions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  suggestion_type TEXT NOT NULL CHECK (
    suggestion_type IN ('mission', 'achievement', 'goal_delegation')
  ),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'adjusted', 'rejected')
  ),
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_ai_suggestions_user_status
  ON ai_suggestions (user_id, status);

CREATE TABLE IF NOT EXISTS job_run_logs (
  id TEXT PRIMARY KEY,
  job_id TEXT,
  user_id TEXT,
  action_type TEXT NOT NULL,
  trigger_source TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  ran_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_job_run_logs_ran_at
  ON job_run_logs (ran_at DESC);
