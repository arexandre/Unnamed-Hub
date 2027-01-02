CREATE TABLE IF NOT EXISTS finance_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('checking', 'cash', 'credit_card', 'savings', 'investment')),
  initial_balance_cents INTEGER NOT NULL DEFAULT 0,
  credit_limit_cents INTEGER NOT NULL DEFAULT 0,
  closing_day INTEGER,
  due_day INTEGER,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_archived
  ON finance_accounts (user_id, is_archived);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('income', 'expense', 'transfer')),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'geral',
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  tx_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending')),
  is_household INTEGER NOT NULL DEFAULT 0,
  split_count INTEGER NOT NULL DEFAULT 1,
  recurring_bill_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_date
  ON finance_transactions (user_id, tx_date, deleted_at);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_category_date
  ON finance_transactions (user_id, category, tx_date);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_household_date
  ON finance_transactions (is_household, tx_date, deleted_at);

CREATE TABLE IF NOT EXISTS finance_recurring_bills (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  account_id TEXT,
  tx_type TEXT NOT NULL DEFAULT 'expense' CHECK (tx_type IN ('income', 'expense')),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'fixo',
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  due_day INTEGER NOT NULL CHECK (due_day >= 1 AND due_day <= 31),
  is_household INTEGER NOT NULL DEFAULT 0,
  split_count INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_bills_user_active_due
  ON finance_recurring_bills (user_id, is_active, due_day);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  category TEXT NOT NULL,
  monthly_limit_cents INTEGER NOT NULL CHECK (monthly_limit_cents >= 0),
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_budgets_unique
  ON finance_budgets (user_id, category);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  model_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'error', 'quota_blocked')),
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_created
  ON ai_usage_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_status
  ON ai_usage_logs (created_at DESC, status);
