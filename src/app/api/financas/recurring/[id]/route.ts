import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import type { FinanceRecurringBillRow } from '@/core/db/financesService';
import { normalizeFinanceCategory } from '@/core/finances/money';

export const dynamic = 'force-dynamic';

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
    .prepare('SELECT * FROM finance_recurring_bills WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<FinanceRecurringBillRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Conta fixa não encontrada.' }, { status: 404 });
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : existing.title;
  const txType =
    body.txType === 'income' || body.txType === 'expense' ? body.txType : existing.tx_type;
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? normalizeFinanceCategory(body.category)
      : existing.category;
  const amountCents =
    body.amountCents !== undefined && Number.isFinite(Number(body.amountCents))
      ? Math.max(0, Math.round(Number(body.amountCents)))
      : existing.amount_cents;
  const dueDay =
    body.dueDay !== undefined && Number.isFinite(Number(body.dueDay))
      ? Math.max(1, Math.min(31, Math.round(Number(body.dueDay))))
      : existing.due_day;
  const isHousehold =
    typeof body.isHousehold === 'boolean'
      ? body.isHousehold
        ? 1
        : 0
      : existing.is_household;
  const splitCount = isHousehold
    ? Math.max(1, Math.min(20, Math.round(Number(body.splitCount ?? existing.split_count ?? 2) || 2)))
    : 1;
  const isActive =
    typeof body.isActive === 'boolean' ? (body.isActive ? 1 : 0) : existing.is_active;
  const notes =
    typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : existing.notes;

  let accountId = existing.account_id;
  if (body.accountId === null || body.accountId === '') {
    accountId = null;
  } else if (typeof body.accountId === 'string' && body.accountId.trim()) {
    const owned = await auth.db
      .prepare('SELECT id FROM finance_accounts WHERE id = ? AND user_id = ?')
      .bind(body.accountId.trim(), auth.user.id)
      .first<{ id: string }>();
    if (owned) accountId = owned.id;
  }

  await auth.db
    .prepare(
      `UPDATE finance_recurring_bills
          SET account_id = ?, tx_type = ?, title = ?, category = ?, amount_cents = ?,
              due_day = ?, is_household = ?, split_count = ?, is_active = ?, notes = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      accountId,
      txType,
      title,
      category,
      amountCents,
      dueDay,
      isHousehold,
      splitCount,
      isActive,
      notes,
      new Date().toISOString(),
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    bill: {
      id,
      accountId,
      txType,
      title,
      category,
      amountCents,
      dueDay,
      isHousehold: isHousehold === 1,
      splitCount,
      isActive: isActive === 1,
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
  const res = await auth.db
    .prepare('DELETE FROM finance_recurring_bills WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Conta fixa não encontrada.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
