import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { clampDayOfMonth } from '@/core/calendar/recurrence';
import {
  ensurePrimaryFinanceAccount,
  isValidMonthYm,
  type FinanceRecurringBillRow,
} from '@/core/db/financesService';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: { monthYm?: unknown; accountId?: unknown } = {};
  try {
    body = (await request.json()) as { monthYm?: unknown; accountId?: unknown };
  } catch {
    body = {};
  }

  const logicalToday = getLogicalDate(new Date());
  const monthYm =
    typeof body.monthYm === 'string' && isValidMonthYm(body.monthYm.trim())
      ? body.monthYm.trim()
      : logicalToday.slice(0, 7);

  const bill = await auth.db
    .prepare('SELECT * FROM finance_recurring_bills WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<FinanceRecurringBillRow>();

  if (!bill) {
    return NextResponse.json({ ok: false, error: 'Conta fixa não encontrada.' }, { status: 404 });
  }

  // Idempotency: check if already paid in this month
  const existingPaid = await auth.db
    .prepare(
      `SELECT id FROM finance_transactions
        WHERE user_id = ?
          AND recurring_bill_id = ?
          AND deleted_at IS NULL
          AND status = 'paid'
          AND substr(tx_date, 1, 7) = ?
        LIMIT 1`
    )
    .bind(auth.user.id, bill.id, monthYm)
    .first<{ id: string }>();

  if (existingPaid?.id) {
    return NextResponse.json({
      ok: true,
      alreadyPaid: true,
      transactionId: existingPaid.id,
    });
  }

  const [y, m] = monthYm.split('-').map(Number);
  const clampedDay = clampDayOfMonth(y, m, bill.due_day);
  const txDate = `${monthYm}-${String(clampedDay).padStart(2, '0')}`;

  let accountId =
    typeof body.accountId === 'string' && body.accountId.trim()
      ? body.accountId.trim()
      : bill.account_id ?? '';
  if (accountId) {
    const owned = await auth.db
      .prepare('SELECT id FROM finance_accounts WHERE id = ? AND user_id = ?')
      .bind(accountId, auth.user.id)
      .first<{ id: string }>();
    if (!owned) accountId = '';
  }
  if (!accountId) {
    accountId = await ensurePrimaryFinanceAccount(auth.db, auth.user.id);
  }

  const txId = createId('ftx');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO finance_transactions
         (id, user_id, account_id, tx_type, title, category, amount_cents, tx_date, status, is_household, split_count, recurring_bill_id, notes, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      txId,
      auth.user.id,
      accountId,
      bill.tx_type,
      bill.title,
      bill.category,
      bill.amount_cents,
      txDate,
      bill.is_household,
      bill.split_count,
      bill.id,
      bill.notes,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      alreadyPaid: false,
      transactionId: txId,
      txDate,
    },
    { status: 201 }
  );
}
