import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { clampDayNullable, type FinanceAccountRow } from '@/core/db/financesService';
import type { FinanceAccountType } from '@/core/finances/money';

export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set<FinanceAccountType>([
  'checking',
  'cash',
  'credit_card',
  'savings',
  'investment',
]);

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
    .prepare('SELECT * FROM finance_accounts WHERE id = ? AND user_id = ?')
    .bind(id, auth.user.id)
    .first<FinanceAccountRow>();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Conta não encontrada.' }, { status: 404 });
  }

  const name =
    typeof body.name === 'string' && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : existing.name;
  const accountType =
    typeof body.accountType === 'string' && VALID_TYPES.has(body.accountType as FinanceAccountType)
      ? (body.accountType as FinanceAccountType)
      : existing.account_type;
  const initialBalanceCents =
    body.initialBalanceCents !== undefined && Number.isFinite(Number(body.initialBalanceCents))
      ? Math.round(Number(body.initialBalanceCents))
      : existing.initial_balance_cents;
  const creditLimitCents =
    body.creditLimitCents !== undefined && Number.isFinite(Number(body.creditLimitCents))
      ? Math.max(0, Math.round(Number(body.creditLimitCents)))
      : existing.credit_limit_cents;
  const closingDay =
    body.closingDay !== undefined ? clampDayNullable(body.closingDay) : existing.closing_day;
  const dueDay = body.dueDay !== undefined ? clampDayNullable(body.dueDay) : existing.due_day;
  const isArchived =
    typeof body.isArchived === 'boolean' ? (body.isArchived ? 1 : 0) : existing.is_archived;

  await auth.db
    .prepare(
      `UPDATE finance_accounts
          SET name = ?, account_type = ?, initial_balance_cents = ?, credit_limit_cents = ?,
              closing_day = ?, due_day = ?, is_archived = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(
      name,
      accountType,
      initialBalanceCents,
      creditLimitCents,
      closingDay,
      dueDay,
      isArchived,
      new Date().toISOString(),
      id,
      auth.user.id
    )
    .run();

  return NextResponse.json({
    ok: true,
    account: {
      id,
      name,
      accountType,
      initialBalanceCents,
      creditLimitCents,
      closingDay,
      dueDay,
      isArchived: isArchived === 1,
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
    .prepare(
      `UPDATE finance_accounts
          SET is_archived = 1, updated_at = ?
        WHERE id = ? AND user_id = ?`
    )
    .bind(new Date().toISOString(), id, auth.user.id)
    .run();

  if ((res.meta.changes ?? 0) === 0) {
    return NextResponse.json({ ok: false, error: 'Conta não encontrada.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}
