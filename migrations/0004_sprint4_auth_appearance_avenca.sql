CREATE TABLE IF NOT EXISTS auth_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user', 'restricted_resident')),
  in_household INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_users_username
  ON auth_users (username);

CREATE INDEX IF NOT EXISTS idx_auth_users_active_role
  ON auth_users (is_active, role);

CREATE TABLE IF NOT EXISTS user_appearance (
  user_id TEXT PRIMARY KEY,
  greeting_name TEXT NOT NULL DEFAULT '',
  greeting_enabled INTEGER NOT NULL DEFAULT 1,
  brand_icon TEXT NOT NULL DEFAULT 'stars' CHECK (brand_icon IN ('stars', 'fish', 'leaf', 'sun', 'heart', 'monogram')),
  palette_preset TEXT NOT NULL DEFAULT 'editorial' CHECK (palette_preset IN ('editorial', 'botanical', 'berry', 'royal_butter', 'graphite', 'custom')),
  custom_colors_json TEXT NOT NULL DEFAULT '{}',
  display_font TEXT NOT NULL DEFAULT 'Bagel Fat One',
  body_font TEXT NOT NULL DEFAULT 'Plus Jakarta Sans',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS avenca_products (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('limpeza', 'tonico', 'serum', 'acido', 'hidratante', 'protetor', 'labial', 'tratamento', 'outro')),
  bottle_style TEXT NOT NULL DEFAULT 'dropper' CHECK (bottle_style IN ('pump', 'dropper', 'tube', 'jar', 'spray')),
  bottle_tone TEXT NOT NULL DEFAULT 'cobalt' CHECK (bottle_tone IN ('cobalt', 'green', 'red', 'amber', 'cream', 'ink')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'low', 'archived')),
  opened_at TEXT,
  expires_at TEXT,
  restock_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_products_user_status_cat
  ON avenca_products (user_id, status, category);

CREATE TABLE IF NOT EXISTS avenca_routine_steps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('manha', 'noite')),
  step_order INTEGER NOT NULL DEFAULT 0,
  days_of_week_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  wait_seconds INTEGER NOT NULL DEFAULT 0,
  instruction TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_steps_user_shift_order
  ON avenca_routine_steps (user_id, shift, is_active, step_order);

CREATE TABLE IF NOT EXISTS avenca_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  business_date TEXT NOT NULL,
  shift TEXT NOT NULL CHECK (shift IN ('manha', 'noite')),
  completed_step_ids_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_logs_user_date_shift
  ON avenca_logs (user_id, business_date, shift, deleted_at);

CREATE INDEX IF NOT EXISTS idx_avenca_logs_habit_event
  ON avenca_logs (habit_event_id);
