CREATE TABLE IF NOT EXISTS inara_counters (
  key TEXT PRIMARY KEY,
  current_value INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inara_task_meta (
  task_id TEXT PRIMARY KEY,
  seq_id INTEGER NOT NULL UNIQUE,
  board_status TEXT NOT NULL DEFAULT 'todo' CHECK (board_status IN ('backlog','todo','in_progress','done')),
  weight INTEGER NOT NULL DEFAULT 2 CHECK (weight BETWEEN 1 AND 5),
  xp_reward INTEGER NOT NULL DEFAULT 10,
  xp_awarded_user_id TEXT,
  due_time TEXT,
  emoji TEXT NOT NULL DEFAULT '',
  is_archived INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_task_meta_board_archived
  ON inara_task_meta (board_status, is_archived);

CREATE INDEX IF NOT EXISTS idx_inara_task_meta_seq
  ON inara_task_meta (seq_id);

CREATE TABLE IF NOT EXISTS inara_shopping_meta (
  item_id TEXT PRIMARY KEY,
  urgency TEXT NOT NULL DEFAULT 'Normal' CHECK (urgency IN ('Alta','Normal','Baixa')),
  estimated_price_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  deadline_date TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_house_settings (
  id TEXT PRIMARY KEY,
  persona_mode TEXT NOT NULL DEFAULT 'sindica' CHECK (persona_mode IN ('acolhedora','sindica','relutante')),
  sarcasm_level INTEGER NOT NULL DEFAULT 2 CHECK (sarcasm_level BETWEEN 0 AND 3),
  idle_time_min INTEGER NOT NULL DEFAULT 180,
  house_address TEXT NOT NULL DEFAULT '',
  house_rules TEXT NOT NULL DEFAULT '',
  custom_persona_notes TEXT NOT NULL DEFAULT '',
  telegram_group_chat_id TEXT,
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_resident_stats (
  user_id TEXT PRIMARY KEY,
  xp_total INTEGER NOT NULL DEFAULT 0,
  telegram_user_id TEXT UNIQUE,
  telegram_chat_id TEXT,
  telegram_username TEXT NOT NULL DEFAULT '',
  personal_context TEXT NOT NULL DEFAULT '',
  food_restrictions TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_telegram_link_codes (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_tg_updates (
  update_id INTEGER PRIMARY KEY,
  telegram_user_id TEXT,
  chat_id TEXT,
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_pending_actions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  telegram_user_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  intent TEXT NOT NULL,
  summary_text TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  expires_at TEXT NOT NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_pending_actions_status_exp
  ON inara_pending_actions (status, expires_at);

CREATE TABLE IF NOT EXISTS inara_chat_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'telegram' CHECK (channel IN ('telegram','web')),
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_chat_history_user_created
  ON inara_chat_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inara_chat_history_role_created
  ON inara_chat_history (role, created_at DESC);

CREATE TABLE IF NOT EXISTS inara_shortcuts (
  id TEXT PRIMARY KEY,
  command TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  response_text TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_house_expenses (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  expense_type TEXT NOT NULL CHECK (expense_type IN ('collective','individual')),
  paid_by_user_id TEXT NOT NULL,
  beneficiary_user_id TEXT,
  category TEXT NOT NULL DEFAULT 'casa',
  expense_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','settled')),
  settled_at TEXT,
  settlement_batch_id TEXT,
  linked_finance_tx_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_house_expenses_status_date
  ON inara_house_expenses (status, deleted_at, expense_date DESC);

CREATE INDEX IF NOT EXISTS idx_inara_house_expenses_payer_status
  ON inara_house_expenses (paid_by_user_id, status);

CREATE TABLE IF NOT EXISTS inara_daily_journal (
  id TEXT PRIMARY KEY,
  journal_date TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  weather_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_routines (
  id TEXT PRIMARY KEY,
  routine_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  schedule_hhmm TEXT,
  days_of_week_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_run_date TEXT,
  last_run_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_bot_logs (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK (level IN ('info','warning','error','critical')),
  category TEXT NOT NULL CHECK (category IN ('auth','ia','parsing','telegram_api','db','routine','media')),
  message TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inara_bot_logs_created_lvl_cat
  ON inara_bot_logs (created_at DESC, level, category);

CREATE TABLE IF NOT EXISTS inara_pantry_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'despensa',
  location TEXT NOT NULL DEFAULT 'armario' CHECK (location IN ('armario','geladeira','freezer','limpeza','outro')),
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'un',
  min_quantity REAL NOT NULL DEFAULT 0,
  expires_at TEXT,
  opened_at TEXT,
  open_shelf_life_days INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  updated_by_user_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_recipes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  servings INTEGER NOT NULL DEFAULT 2,
  prep_minutes INTEGER NOT NULL DEFAULT 20,
  steps_md TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_by_user_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inara_recipe_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  pantry_item_id TEXT,
  ingredient_name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'un'
);
