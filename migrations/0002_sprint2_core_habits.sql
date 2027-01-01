CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  module_key TEXT NOT NULL CHECK (module_key IN ('academia', 'leitura', 'companero', 'geral')),
  title TEXT NOT NULL,
  target_value REAL NOT NULL,
  current_value REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'un.',
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'total')),
  deadline_date TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_goals_user_status
  ON goals (user_id, status, module_key);

CREATE TABLE IF NOT EXISTS gym_workouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  business_date TEXT NOT NULL,
  session_slot TEXT NOT NULL CHECK (session_slot IN ('manha', 'tarde', 'noite', 'livre')),
  split_label TEXT NOT NULL,
  duration_min INTEGER,
  cardio_min INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gym_workouts_user_date
  ON gym_workouts (user_id, business_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_gym_workouts_event
  ON gym_workouts (habit_event_id);

CREATE TABLE IF NOT EXISTS gym_body_metrics (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  measured_date TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  body_fat_pct REAL,
  muscle_mass_kg REAL,
  water_pct REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gym_body_metrics_user_date
  ON gym_body_metrics (user_id, measured_date DESC);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  total_pages INTEGER,
  current_page INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'reading' CHECK (status IN ('reading', 'want', 'done', 'paused')),
  rating INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_books_user_status
  ON books (user_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS reading_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  business_date TEXT NOT NULL,
  pages_read INTEGER NOT NULL,
  end_page INTEGER NOT NULL,
  minutes INTEGER,
  note TEXT NOT NULL DEFAULT '',
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reading_sessions_user_date
  ON reading_sessions (user_id, business_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_reading_sessions_book
  ON reading_sessions (user_id, book_id, deleted_at);

CREATE INDEX IF NOT EXISTS idx_reading_sessions_event
  ON reading_sessions (habit_event_id);

CREATE TABLE IF NOT EXISTS nutrition_targets (
  user_id TEXT PRIMARY KEY,
  daily_kcal_base INTEGER NOT NULL DEFAULT 2000,
  bonus_kcal_reserve INTEGER NOT NULL DEFAULT 300,
  protein_g_target INTEGER NOT NULL DEFAULT 140,
  water_ml_target INTEGER NOT NULL DEFAULT 2500,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nutrition_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  business_date TEXT NOT NULL,
  log_type TEXT NOT NULL CHECK (log_type IN ('meal', 'water')),
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'agua')),
  title TEXT NOT NULL,
  kcal INTEGER NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  water_ml INTEGER NOT NULL DEFAULT 0,
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nutrition_logs_user_date
  ON nutrition_logs (user_id, business_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_nutrition_logs_event
  ON nutrition_logs (habit_event_id);

CREATE TABLE IF NOT EXISTS nutrition_presets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('cafe', 'almoco', 'lanche', 'jantar', 'ceia')),
  kcal INTEGER NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  use_count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nutrition_presets_user_use
  ON nutrition_presets (user_id, use_count DESC, updated_at DESC);
