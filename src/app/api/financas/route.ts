import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  isValidMonthYm,
  mapFinanceAccount,
  mapFinanceBudget,
  mapFinanceRecurringBill,
  mapFinanceTransaction,
  type FinanceAccountRow,
  type FinanceBudgetRow,
  type FinanceRecurringBillRow,
  type FinanceTransactionRow,
} from '@/core/db/financesService';
import {
  computeAccountBalances,
  computeCategoryBudgetProgress,
  computeMonthlyFinancesSummary,
  projectRecurringBillsForMonth,
} from '@/core/finances/money';
import { getMonthRange } from '@/core/sprint3/calendar';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const logicalToday = getLogicalDate(new Date());
  const url = new URL(request.url);
  const monthParam = url.searchParams.get('month');
  const monthYm = monthParam && isValidMonthYm(monthParam) ? monthParam : logicalToday.slice(0, 7);
  const range = getMonthRange(monthYm);

  const [accountsRes, allPaidRes, monthTxRes, billsRes, budgetsRes] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM finance_accounts
          WHERE user_id = ?
          ORDER BY is_archived ASC, created_at ASC`
      )
      .bind(user.id)
      .all<FinanceAccountRow>(),
    db
      .prepare(
        `SELECT * FROM finance_transactions
          WHERE user_id = ? AND deleted_at IS NULL AND status = 'paid'`
      )
      .bind(user.id)
      .all<FinanceTransactionRow>(),
    db
      .prepare(
        `SELECT * FROM finance_transactions
          WHERE user_id = ? AND deleted_at IS NULL
            AND tx_date >= ? AND tx_date <= ?
          ORDER BY tx_date DESC, created_at DESC`
      )
      .bind(user.id, range.start, range.end)
      .all<FinanceTransactionRow>(),
    db
      .prepare(
        `SELECT * FROM finance_recurring_bills
          WHERE user_id = ?
          ORDER BY is_active DESC, due_day ASC, title ASC`
      )
      .bind(user.id)
      .all<FinanceRecurringBillRow>(),
    db
      .prepare(
        `SELECT * FROM finance_budgets
          WHERE user_id = ?
          ORDER BY category ASC`
      )
      .bind(user.id)
      .all<FinanceBudgetRow>(),
  ]);

  const accounts = (accountsRes.results ?? []).map(mapFinanceAccount);
  const allPaidTransactions = (allPaidRes.results ?? []).map(mapFinanceTransaction);
  const monthTransactions = (monthTxRes.results ?? []).map(mapFinanceTransaction);
  const recurringBills = (billsRes.results ?? []).map(mapFinanceRecurringBill);
  const budgets = (budgetsRes.results ?? []).map(mapFinanceBudget);

  const accountBalances = computeAccountBalances(
    accounts.filter((a) => !a.isArchived),
    allPaidTransactions
  );
  const consolidatedBalanceCents = accountBalances.reduce(
    (sum, acc) => sum + acc.currentBalanceCents,
    0
  );
  const summary = computeMonthlyFinancesSummary(monthTransactions);
  const budgetProgress = computeCategoryBudgetProgress(budgets, monthTransactions);
  const projectedBills = projectRecurringBillsForMonth(
    recurringBills,
    monthYm,
    monthTransactions,
    logicalToday
  );

  return NextResponse.json({
    ok: true,
    month: monthYm,
    logicalToday,
    consolidatedBalanceCents,
    summary,
    accounts,
    accountBalances,
    transactions: monthTransactions,
    recurringBills,
    projectedBills,
    budgets,
    budgetProgress,
  });
}
