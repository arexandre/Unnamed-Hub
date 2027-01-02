import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  normalizeFinanceCategory,
  type FinanceRecurringType,
} from '@/core/finances/money';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const txType: FinanceRecurringType = body.txType === 'income' ? 'income' : 'expense';
  const category = normalizeFinanceCategory(
    typeof body.category === 'string' ? body.category : 'fixo'
  );
  const amountCents = Math.max(0, Math.round(Number(body.amountCents ?? 0)));
  const dueDay = Math.max(1, Math.min(31, Math.round(Number(body.dueDay ?? 1) || 1)));
  const isHousehold = body.isHousehold === true || body.isHousehold === 1 ? 1 : 0;
  const splitCount = isHousehold
    ? Math.max(1, Math.min(20, Math.round(Number(body.splitCount ?? 2) || 2)))
    : 1;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Título da conta fixa é obrigatório.' }, { status: 400 });
  }
  if (!Number.isFinite(amountCents)) {
    return NextResponse.json({ ok: false, error: 'Valor inválido.' }, { status: 400 });
  }

  let accountId: string | null = null;
  if (typeof body.accountId === 'string' && body.accountId.trim()) {
    const owned = await auth.db
      .prepare('SELECT id FROM finance_accounts WHERE id = ? AND user_id = ?')
      .bind(body.accountId.trim(), auth.user.id)
      .first<{ id: string }>();
    if (owned) accountId = owned.id;
  }

  const id = createId('fbill');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO finance_recurring_bills
         (id, user_id, account_id, tx_type, title, category, amount_cents, due_day, is_household, split_count, is_active, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      accountId,
      txType,
      title,
      category,
      amountCents,
      dueDay,
      isHousehold,
      splitCount,
      notes,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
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
        isActive: true,
        notes,
      },
    },
    { status: 201 }
  );
}
