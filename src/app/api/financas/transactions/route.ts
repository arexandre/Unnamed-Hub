import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  ensurePrimaryFinanceAccount,
  isValidIsoDateSimple,
} from '@/core/db/financesService';
import {
  normalizeFinanceCategory,
  type FinanceTxStatus,
  type FinanceTxType,
} from '@/core/finances/money';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_TX_TYPES = new Set<FinanceTxType>(['income', 'expense', 'transfer']);
const VALID_STATUSES = new Set<FinanceTxStatus>(['paid', 'pending']);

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
  const txTypeRaw = typeof body.txType === 'string' ? body.txType.trim() : 'expense';
  const txType: FinanceTxType = VALID_TX_TYPES.has(txTypeRaw as FinanceTxType)
    ? (txTypeRaw as FinanceTxType)
    : 'expense';
  const amountCents = Math.round(Number(body.amountCents ?? 0));
  const txDateRaw =
    typeof body.txDate === 'string' && isValidIsoDateSimple(body.txDate.trim())
      ? body.txDate.trim()
      : getLogicalDate(new Date());
  const statusRaw = typeof body.status === 'string' ? body.status.trim() : 'paid';
  const status: FinanceTxStatus = VALID_STATUSES.has(statusRaw as FinanceTxStatus)
    ? (statusRaw as FinanceTxStatus)
    : 'paid';
  const category = normalizeFinanceCategory(
    typeof body.category === 'string' ? body.category : 'geral'
  );
  const isHousehold = body.isHousehold === true || body.isHousehold === 1 ? 1 : 0;
  const splitCount = isHousehold
    ? Math.max(1, Math.min(20, Math.round(Number(body.splitCount ?? 2) || 2)))
    : 1;
  const recurringBillId =
    typeof body.recurringBillId === 'string' && body.recurringBillId.trim()
      ? body.recurringBillId.trim()
      : null;
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  if (!title) {
    return NextResponse.json({ ok: false, error: 'Descrição é obrigatória.' }, { status: 400 });
  }
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    return NextResponse.json({ ok: false, error: 'Valor inválido.' }, { status: 400 });
  }

  let accountId =
    typeof body.accountId === 'string' && body.accountId.trim()
      ? body.accountId.trim()
      : '';
  if (accountId) {
    const owned = await auth.db
      .prepare('SELECT id FROM finance_accounts WHERE id = ? AND user_id = ?')
      .bind(accountId, auth.user.id)
      .first<{ id: string }>();
    if (!owned) {
      accountId = '';
    }
  }
  if (!accountId) {
    accountId = await ensurePrimaryFinanceAccount(auth.db, auth.user.id);
  }

  const id = createId('ftx');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO finance_transactions
         (id, user_id, account_id, tx_type, title, category, amount_cents, tx_date, status, is_household, split_count, recurring_bill_id, notes, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      auth.user.id,
      accountId,
      txType,
      title,
      category,
      amountCents,
      txDateRaw,
      status,
      isHousehold,
      splitCount,
      recurringBillId,
      notes,
      nowIso,
      nowIso
    )
    .run();

  return NextResponse.json(
    {
      ok: true,
      transaction: {
        id,
        accountId,
        txType,
        title,
        category,
        amountCents,
        txDate: txDateRaw,
        status,
        isHousehold: isHousehold === 1,
        splitCount,
        recurringBillId,
        notes,
      },
    },
    { status: 201 }
  );
}
