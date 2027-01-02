CREATE TABLE IF NOT EXISTS catalog_foods (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'taco_br' CHECK (source IN ('taco_br','open_food_facts','custom')),
  owner_user_id TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'geral',
  kcal_per_100g REAL NOT NULL DEFAULT 0,
  protein_g_per_100g REAL NOT NULL DEFAULT 0,
  carbs_g_per_100g REAL NOT NULL DEFAULT 0,
  fat_g_per_100g REAL NOT NULL DEFAULT 0,
  fiber_g_per_100g REAL NOT NULL DEFAULT 0,
  sodium_mg_per_100g REAL NOT NULL DEFAULT 0,
  serving_label TEXT NOT NULL DEFAULT '100g',
  serving_grams REAL NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_foods_search
  ON catalog_foods (search_text);

CREATE INDEX IF NOT EXISTS idx_catalog_foods_barcode
  ON catalog_foods (barcode);

CREATE INDEX IF NOT EXISTS idx_catalog_foods_category_source
  ON catalog_foods (category, source);

CREATE TABLE IF NOT EXISTS catalog_shopping_staples (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  shopping_category TEXT NOT NULL DEFAULT 'mercado' CHECK (shopping_category IN ('mercado','limpeza','hortifruti','pets','farmacia','casa')),
  default_unit TEXT NOT NULL DEFAULT 'un',
  default_location TEXT NOT NULL DEFAULT 'armario' CHECK (default_location IN ('armario','geladeira','freezer','limpeza','outro')),
  default_open_shelf_life_days INTEGER,
  is_pantry_trackable INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_shopping_search
  ON catalog_shopping_staples (search_text);

CREATE INDEX IF NOT EXISTS idx_catalog_shopping_category
  ON catalog_shopping_staples (shopping_category);

CREATE TABLE IF NOT EXISTS catalog_skincare_products (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'curated_br' CHECK (source IN ('curated_br','open_beauty_facts','custom')),
  barcode TEXT,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'serum',
  body_zone TEXT NOT NULL DEFAULT 'face' CHECK (body_zone IN ('face','body','face_body','targeted')),
  volume TEXT NOT NULL DEFAULT '30ml',
  bottle_style TEXT NOT NULL DEFAULT 'dropper' CHECK (bottle_style IN ('dropper','pump','tube','jar','spray')),
  accent_color TEXT NOT NULL DEFAULT '#1A3626',
  key_actives_json TEXT NOT NULL DEFAULT '[]',
  intensity_level INTEGER NOT NULL DEFAULT 1 CHECK (intensity_level BETWEEN 1 AND 3),
  turns_json TEXT NOT NULL DEFAULT '["day","night"]',
  pao_months INTEGER NOT NULL DEFAULT 12 CHECK (pao_months IN (3,6,12)),
  wait_time_seconds INTEGER NOT NULL DEFAULT 0,
  inci_raw TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_skincare_search
  ON catalog_skincare_products (search_text);

CREATE INDEX IF NOT EXISTS idx_catalog_skincare_barcode
  ON catalog_skincare_products (barcode);

CREATE TABLE IF NOT EXISTS catalog_exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  search_text TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  equipment TEXT NOT NULL DEFAULT 'livre',
  default_slot_hint TEXT NOT NULL DEFAULT 'livre',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_exercises_group_search
  ON catalog_exercises (muscle_group, search_text);
