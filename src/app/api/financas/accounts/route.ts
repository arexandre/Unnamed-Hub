import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { clampDayNullable } from '@/core/db/financesService';
import type { FinanceAccountType } from '@/core/finances/money';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set<FinanceAccountType>([
  'checking',
  'cash',
  'credit_card',
  'savings',
  'investment',
]);

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const accountTypeRaw =
    typeof body.accountType === 'string' ? body.accountType.trim() : 'checking';
  const accountType: FinanceAccountType = VALID_TYPES.has(accountTypeRaw as FinanceAccountType)
    ? (accountTypeRaw as FinanceAccountType)
    : 'checking';

  if (!name) {
    return NextResponse.json({ ok: false, error: 'Nome da conta é obrigatório.' }, { status: 400 });
  }

  const initialBalanceCents = Math.round(Number(body.initialBalanceCents ?? 0));
  const creditLimitCents = Math.max(0, Math.round(Number(body.creditLimitCents ?? 0)));
  if (!Number.isFinite(initialBalanceCents)) {
    return NextResponse.json({ ok: false, error: 'Saldo inicial inválido.' }, { status: 400 });
  }

  const closingDay = clampDayNullable(body.closingDay);
  const dueDay = clampDayNullable(body.dueDay);
  const id = createId('facc');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO finance_accounts
         (id, user_id, name, account_type, initial_balance_cents, credit_limit_cents, closing_day, due_day, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      name,
      accountType,
      initialBalanceCents,
      creditLimitCents,
      closingDay,
      dueDay,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      account: {
        id,
        name,
        accountType,
        initialBalanceCents,
        creditLimitCents,
        closingDay,
        dueDay,
        isArchived: false,
      },
    },
    { status: 201 }
  );
}
