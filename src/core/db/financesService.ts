import { createId } from '../id';
import type {
  FinanceAccountInput,
  FinanceAccountType,
  FinanceBudgetInput,
  FinanceRecurringBillInput,
  FinanceRecurringType,
  FinanceTransactionInput,
  FinanceTxStatus,
  FinanceTxType,
} from '../finances/money';
import type { D1Database } from './d1';

export interface FinanceAccountRow {
  id: string;
  user_id: string;
  name: string;
  account_type: FinanceAccountType;
  initial_balance_cents: number;
  credit_limit_cents: number;
  closing_day: number | null;
  due_day: number | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

export interface FinanceTransactionRow {
  id: string;
  user_id: string;
  account_id: string;
  tx_type: FinanceTxType;
  title: string;
  category: string;
  amount_cents: number;
  tx_date: string;
  status: FinanceTxStatus;
  is_household: number;
  split_count: number;
  recurring_bill_id: string | null;
  notes: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceRecurringBillRow {
  id: string;
  user_id: string;
  account_id: string | null;
  tx_type: FinanceRecurringType;
  title: string;
  category: string;
  amount_cents: number;
  due_day: number;
  is_household: number;
  split_count: number;
  is_active: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceBudgetRow {
  id: string;
  user_id: string;
  category: string;
  monthly_limit_cents: number;
  updated_at: string;
}

export function mapFinanceAccount(row: FinanceAccountRow): FinanceAccountInput {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    accountType: row.account_type,
    initialBalanceCents: Math.round(Number(row.initial_balance_cents ?? 0)),
    creditLimitCents: Math.round(Number(row.credit_limit_cents ?? 0)),
    closingDay: row.closing_day !== null && row.closing_day !== undefined ? Number(row.closing_day) : null,
    dueDay: row.due_day !== null && row.due_day !== undefined ? Number(row.due_day) : null,
    isArchived: row.is_archived === 1,
  };
}

export function mapFinanceTransaction(row: FinanceTransactionRow): FinanceTransactionInput {
  return {
    id: row.id,
    userId: row.user_id,
    accountId: row.account_id,
    txType: row.tx_type,
    title: row.title,
    category: row.category,
    amountCents: Math.max(0, Math.round(Number(row.amount_cents ?? 0))),
    txDate: row.tx_date,
    status: row.status,
    isHousehold: row.is_household === 1,
    splitCount: Math.max(1, Math.round(Number(row.split_count ?? 1))),
    recurringBillId: row.recurring_bill_id ?? null,
    notes: row.notes ?? '',
  };
}

export function mapFinanceRecurringBill(row: FinanceRecurringBillRow): FinanceRecurringBillInput {
  return {
    id: row.id,
    userId: row.user_id,
    accountId: row.account_id ?? null,
    txType: row.tx_type,
    title: row.title,
    category: row.category,
    amountCents: Math.max(0, Math.round(Number(row.amount_cents ?? 0))),
    dueDay: Math.max(1, Math.min(31, Math.round(Number(row.due_day ?? 1)))),
    isHousehold: row.is_household === 1,
    splitCount: Math.max(1, Math.round(Number(row.split_count ?? 1))),
    isActive: row.is_active === 1,
    notes: row.notes ?? '',
  };
}

export function mapFinanceBudget(row: FinanceBudgetRow): FinanceBudgetInput {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    monthlyLimitCents: Math.max(0, Math.round(Number(row.monthly_limit_cents ?? 0))),
  };
}

export async function ensurePrimaryFinanceAccount(
  db: D1Database,
  userId: string
): Promise<string> {
  const existing = await db
    .prepare(
      `SELECT id FROM finance_accounts
        WHERE user_id = ? AND is_archived = 0
        ORDER BY created_at ASC
        LIMIT 1`
    )
    .bind(userId)
    .first<{ id: string }>();

  if (existing?.id) return existing.id;

  const id = createId('facc');
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO finance_accounts
         (id, user_id, name, account_type, initial_balance_cents, credit_limit_cents, closing_day, due_day, is_archived, created_at, updated_at)
       VALUES (?, ?, 'Conta Principal', 'checking', 0, 0, NULL, NULL, 0, ?, ?)`
    )
    .bind(id, userId, nowIso, nowIso)
    .run();

  return id;
}

export function isValidIsoDateSimple(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidMonthYm(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

export function clampDayNullable(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(1, Math.min(31, Math.round(num)));
}
