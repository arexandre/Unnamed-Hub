CREATE TABLE IF NOT EXISTS avenca_profiles (
  user_id TEXT PRIMARY KEY,
  city TEXT NOT NULL DEFAULT '',
  menstruates INTEGER NOT NULL DEFAULT 0,
  hormonal_profile TEXT NOT NULL DEFAULT 'testosterone' CHECK (hormonal_profile IN ('estrogen','testosterone','transition')),
  cycle_phase TEXT NOT NULL DEFAULT 'folicular' CHECK (cycle_phase IN ('folicular','ovulatoria','lutea','menstrual')),
  skin_type TEXT NOT NULL DEFAULT 'mista' CHECK (skin_type IN ('mista','oleosa','seca','sensivel','normal')),
  body_skin_type TEXT NOT NULL DEFAULT 'normal',
  skin_tone_label TEXT NOT NULL DEFAULT '',
  hot_shower_sensitivity TEXT NOT NULL DEFAULT 'moderada' CHECK (hot_shower_sensitivity IN ('baixa','moderada','alta','critica')),
  suspected_conditions_json TEXT NOT NULL DEFAULT '[]',
  travel_mode INTEGER NOT NULL DEFAULT 0,
  travel_scenario TEXT NOT NULL DEFAULT 'coastal_uv' CHECK (travel_scenario IN ('mountain_cold','coastal_uv','arid_ac')),
  plant_streak_days INTEGER NOT NULL DEFAULT 0,
  plant_growth_days INTEGER NOT NULL DEFAULT 0,
  plant_points INTEGER NOT NULL DEFAULT 0,
  last_checkin_date TEXT,
  spf_count_today INTEGER NOT NULL DEFAULT 0,
  spf_date TEXT,
  shaved_at TEXT,
  thirsty INTEGER NOT NULL DEFAULT 0,
  barrier_resting INTEGER NOT NULL DEFAULT 0,
  active_playlist_id TEXT,
  today_custom_product_ids_json TEXT NOT NULL DEFAULT '[]',
  face_zones_json TEXT NOT NULL DEFAULT '{"forehead":"stable","eyes":"stable","nose":"stable","cheeks":"stable","upper_lip":"stable","chin_jaw":"stable","neck":"stable"}',
  event_prep_json TEXT NOT NULL DEFAULT '{}',
  last_quick_checkin_json TEXT NOT NULL DEFAULT '{}',
  master_anamnesis_json TEXT NOT NULL DEFAULT '{}',
  active_player_step_json TEXT NOT NULL DEFAULT '{}',
  read_notification_ids_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS avenca_product_meta (
  product_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  volume TEXT NOT NULL DEFAULT '30ml',
  body_zone TEXT NOT NULL DEFAULT 'face' CHECK (body_zone IN ('face','body','face_body','targeted')),
  accent_color TEXT,
  active_ingredient TEXT NOT NULL DEFAULT '',
  key_actives_json TEXT NOT NULL DEFAULT '[]',
  usage_period_json TEXT NOT NULL DEFAULT '["daily"]',
  intensity_level INTEGER NOT NULL DEFAULT 1 CHECK (intensity_level BETWEEN 1 AND 3),
  intensity_pending_ai INTEGER NOT NULL DEFAULT 0,
  wait_time_seconds INTEGER NOT NULL DEFAULT 0,
  in_routine INTEGER NOT NULL DEFAULT 1,
  usage_count INTEGER NOT NULL DEFAULT 0,
  pao_months INTEGER NOT NULL DEFAULT 12 CHECK (pao_months IN (3,6,12)),
  is_holy_grail INTEGER NOT NULL DEFAULT 0,
  is_shared INTEGER NOT NULL DEFAULT 0,
  quarantined INTEGER NOT NULL DEFAULT 0,
  incompatible_reason TEXT NOT NULL DEFAULT '',
  incompatible_at TEXT,
  restocked_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_product_meta_user_q_zone
  ON avenca_product_meta (user_id, quarantined, body_zone);

CREATE TABLE IF NOT EXISTS avenca_playlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  focus TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT 'face' CHECK (scope IN ('face','body','full')),
  recommended_turn TEXT NOT NULL DEFAULT 'any' CHECK (recommended_turn IN ('morning','night','any')),
  is_system_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_playlists_user_scope
  ON avenca_playlists (user_id, scope);

CREATE TABLE IF NOT EXISTS avenca_playlist_products (
  id TEXT PRIMARY KEY,
  playlist_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  step_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_avenca_playlist_products_unique
  ON avenca_playlist_products (playlist_id, product_id);

CREATE TABLE IF NOT EXISTS avenca_vitality_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('morning_routine','night_routine','unassisted_checkin','spf_boost','full_day_bonus','daily_mission','daily_pulse')),
  points INTEGER NOT NULL,
  logged_date TEXT NOT NULL,
  habit_event_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_vitality_logs_user_date
  ON avenca_vitality_logs (user_id, logged_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_avenca_vitality_logs_habit_event
  ON avenca_vitality_logs (habit_event_id);

CREATE TABLE IF NOT EXISTS avenca_daily_missions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mission_key TEXT NOT NULL,
  title TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 10,
  icon TEXT NOT NULL DEFAULT 'sun' CHECK (icon IN ('sun','droplets','moon')),
  completed INTEGER NOT NULL DEFAULT 0,
  mission_date TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_avenca_daily_missions_unique
  ON avenca_daily_missions (user_id, mission_key, mission_date);

CREATE TABLE IF NOT EXISTS avenca_sos_crises (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  target_zone TEXT NOT NULL DEFAULT 'face' CHECK (target_zone IN ('face','body')),
  reason TEXT NOT NULL,
  day_current INTEGER NOT NULL DEFAULT 1,
  day_total INTEGER NOT NULL DEFAULT 5,
  crisis_start_log_id TEXT,
  clinical_payload_json TEXT NOT NULL DEFAULT '{}',
  started_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_avenca_sos_crises_user_active
  ON avenca_sos_crises (user_id, is_active);

CREATE TABLE IF NOT EXISTS avenca_sos_logs (
  id TEXT PRIMARY KEY,
  crisis_id TEXT,
  user_id TEXT NOT NULL,
  target_zone TEXT NOT NULL DEFAULT 'face' CHECK (target_zone IN ('face','body')),
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 5),
  symptoms_json TEXT NOT NULL DEFAULT '[]',
  what_happened TEXT NOT NULL DEFAULT '',
  duration_label TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  clinical_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_sos_logs_user_created
  ON avenca_sos_logs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS avenca_context_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  raw_text TEXT NOT NULL DEFAULT '',
  stress_level INTEGER NOT NULL DEFAULT 3 CHECK (stress_level BETWEEN 1 AND 5),
  extracted_tags_json TEXT NOT NULL DEFAULT '[]',
  biological_insight TEXT NOT NULL DEFAULT '',
  metrics_json TEXT NOT NULL DEFAULT '{}',
  pulse_payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_context_entries_user_created
  ON avenca_context_entries (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS avenca_medications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'geral',
  photosensitive_alert INTEGER NOT NULL DEFAULT 0,
  barrier_impact TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_medications_user_active
  ON avenca_medications (user_id, active);

CREATE TABLE IF NOT EXISTS avenca_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('master_anamnesis','weekly','cycle_14d','cycle_28d','monthly_dossier')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  metrics_json TEXT NOT NULL DEFAULT '{}',
  guardian_report_json TEXT NOT NULL DEFAULT '{}',
  accepted_cultivation_pact INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_assessments_user_kind
  ON avenca_assessments (user_id, kind, submitted_at DESC);

CREATE TABLE IF NOT EXISTS avenca_shared_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  friend_user_id TEXT,
  friend_name TEXT NOT NULL,
  friend_skin_type TEXT NOT NULL DEFAULT 'mista',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending','accepted','revoked')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_avenca_shared_connections_user_status
  ON avenca_shared_connections (user_id, status);
