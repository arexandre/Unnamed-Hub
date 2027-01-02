import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  isValidIsoDateSimple,
  type FinanceTransactionRow,
} from '@/core/db/financesService';
import {
  normalizeFinanceCategory,
  type FinanceTxStatus,
  type FinanceTxType,
} from '@/core/finances/money';

export const dynamic = 'force-dynamic';

const VALID_TX_TYPES = new Set<FinanceTxType>(['income', 'expense', 'transfer']);
const VALID_STATUSES = new Set<FinanceTxStatus>(['paid', 'pending']);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const existing = await auth.db
    .prepare(
      'SELECT * FROM finance_transactions WHERE id = ? AND user_id = ? AND deleted_at IS NULL'
    )
    .bind(id, auth.user.id)
    .first<FinanceTransactionRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Lançamento não encontrado.' }, { status: 404 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : existing.title;
  const txType =
    typeof body.txType === 'string' && VALID_TX_TYPES.has(body.txType as FinanceTxType)
      ? (body.txType as FinanceTxType)
      : existing.tx_type;
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? normalizeFinanceCategory(body.category)
      : existing.category;
  const amountCents =
    body.amountCents !== undefined && Number.isFinite(Number(body.amountCents))
      ? Math.max(0, Math.round(Number(body.amountCents)))
      : existing.amount_cents;
  const txDate =
    typeof body.txDate === 'string' && isValidIsoDateSimple(body.txDate.trim())
      ? body.txDate.trim()
      : existing.tx_date;
  const status =
    typeof body.status === 'string' && VALID_STATUSES.has(body.status as FinanceTxStatus)
      ? (body.status as FinanceTxStatus)
      : existing.status;
  const isHousehold =
    typeof body.isHousehold === 'boolean'
      ? body.isHousehold
        ? 1
        : 0
      : existing.is_household;
  const splitCount = isHousehold
    ? Math.max(
        1,
        Math.min(
          20,
          Math.round(Number(body.splitCount ?? existing.split_count ?? 2) || 2)
        )
      )
    : 1;
  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : existing.notes;

  let accountId = existing.account_id;
  if (typeof body.accountId === 'string' && body.accountId.trim()) {
    const owned = await auth.db
      .prepare('SELECT id FROM finance_accounts WHERE id = ? AND user_id = ?')
      .bind(body.accountId.trim(), auth.user.id)
      .first<{ id: string }>();
    if (owned) accountId = owned.id;
  }

  await auth.db
    .prepare(
      `UPDATE finance_transactions
          SET account_id = ?, tx_type = ?, title = ?, category = ?, amount_cents = ?,
              tx_date = ?, status = ?, is_household = ?, split_count = ?, notes = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      accountId,
      txType,
      title,
      category,
      amountCents,
      txDate,
      status,
      isHousehold,
      splitCount,
      notes,
      new Date().toISOString(),
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    transaction: {
      id,
      accountId,
      txType,
      title,
      category,
      amountCents,
      txDate,
      status,
      isHousehold: isHousehold === 1,
      splitCount,
      recurringBillId: existing.recurring_bill_id,
      notes,
    },
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const nowIso = new Date().toISOString();
  const res = await auth.db
    .prepare(
      `UPDATE finance_transactions
          SET deleted_at = ?, updated_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL`
    )
    .bind(nowIso, nowIso, id, auth.user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Lançamento não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id, deletedAt: nowIso });
}
