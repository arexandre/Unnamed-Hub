CREATE TABLE IF NOT EXISTS user_availability_schedules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  block_type TEXT NOT NULL CHECK (block_type IN ('sleep', 'work')),
  label TEXT NOT NULL,
  days_of_week_json TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_avail_sched_user
  ON user_availability_schedules (user_id, block_type, is_active);

CREATE TABLE IF NOT EXISTS user_time_off (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('vacation_away', 'day_off_home', 'holiday', 'medical')),
  title TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  hide_work_blocks INTEGER NOT NULL DEFAULT 1,
  pause_streak INTEGER NOT NULL DEFAULT 0,
  unavailable_for_inara INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_time_off_user_dates
  ON user_time_off (user_id, start_date, end_date, deleted_at);

CREATE TABLE IF NOT EXISTS calendar_categories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'cobalt' CHECK (color_token IN ('cobalt', 'green', 'red', 'amber', 'ink', 'plum')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calendar_categories_user
  ON calendar_categories (user_id, name);

CREATE TABLE IF NOT EXISTS calendar_recurring_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category_id TEXT,
  start_date TEXT NOT NULL,
  end_date TEXT,
  start_time TEXT,
  end_time TEXT,
  recurrence_type TEXT NOT NULL DEFAULT 'none' CHECK (recurrence_type IN ('none', 'daily', 'weekly', 'monthly_day', 'monthly_last_business_day', 'yearly')),
  recurrence_days_json TEXT NOT NULL DEFAULT '[]',
  recurrence_day_of_month INTEGER,
  is_actionable INTEGER NOT NULL DEFAULT 1,
  blocks_inara INTEGER NOT NULL DEFAULT 0,
  is_household INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cal_recurring_user_start
  ON calendar_recurring_items (user_id, start_date, deleted_at);

CREATE TABLE IF NOT EXISTS calendar_occurrence_logs (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  occurrence_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'skipped')),
  completed_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cal_occ_unique
  ON calendar_occurrence_logs (item_id, occurrence_date);

CREATE TABLE IF NOT EXISTS calendar_ics_feeds (
  user_id TEXT PRIMARY KEY,
  export_token TEXT NOT NULL UNIQUE,
  export_enabled INTEGER NOT NULL DEFAULT 0,
  google_import_url TEXT NOT NULL DEFAULT '',
  last_synced_at TEXT,
  last_sync_error TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calendar_external_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  external_uid TEXT NOT NULL,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  is_all_day INTEGER NOT NULL DEFAULT 0,
  blocks_inara INTEGER NOT NULL DEFAULT 1,
  synced_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cal_ext_events_user_date
  ON calendar_external_events (user_id, event_date);

CREATE TABLE IF NOT EXISTS user_module_permissions (
  user_id TEXT PRIMARY KEY,
  allowed_modules_json TEXT NOT NULL DEFAULT '["academia","leitura","companero","avenca","inara","financas","layers","metas","calendario"]',
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_policies (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL
);
