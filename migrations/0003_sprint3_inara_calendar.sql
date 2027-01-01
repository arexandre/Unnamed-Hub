CREATE TABLE IF NOT EXISTS inara_tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT 'geral',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  due_date TEXT,
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
  assigned_to_user_id TEXT,
  created_by_user_id TEXT NOT NULL,
  completed_by_user_id TEXT,
  completed_at TEXT,
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_tasks_status_due
  ON inara_tasks (status, due_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_inara_tasks_due
  ON inara_tasks (due_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_inara_tasks_event
  ON inara_tasks (habit_event_id);

CREATE TABLE IF NOT EXISTS inara_shopping_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'mercado' CHECK (category IN ('mercado', 'limpeza', 'hortifruti', 'pets', 'farmacia', 'casa')),
  quantity TEXT NOT NULL DEFAULT '',
  is_checked INTEGER NOT NULL DEFAULT 0,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  added_by_user_id TEXT NOT NULL,
  checked_by_user_id TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_shopping_checked_cat
  ON inara_shopping_items (is_checked, category, updated_at DESC);

CREATE TABLE IF NOT EXISTS inara_notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  author_user_id TEXT NOT NULL,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_notes_pinned
  ON inara_notes (deleted_at, pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_time TEXT,
  category TEXT NOT NULL DEFAULT 'pessoal' CHECK (category IN ('pessoal', 'casa', 'saude', 'estudo', 'trabalho')),
  notes TEXT NOT NULL DEFAULT '',
  is_household INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_user_date
  ON calendar_events (user_id, event_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_calendar_events_household_date
  ON calendar_events (is_household, event_date, deleted_at);
