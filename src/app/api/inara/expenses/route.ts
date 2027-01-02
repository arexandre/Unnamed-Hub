import { NextResponse } from 'next/server';
import { createId } from '@/core/id';
import {
  authorizeInaraV2,
  createHouseExpense,
  parseCurrencyToCents,
} from '@/core/inara/inaraV2Handlers';
import { getActiveHouseholdResidents } from '@/core/inara/inaraRepo';
import { computePersonalMirrorShareCents } from '@/core/inara/quickShopping';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const description = String(body.description ?? '').trim();
  if (!description) {
    return NextResponse.json({ ok: false, error: 'Descrição obrigatória.' }, { status: 400 });
  }

  const amountCents =
    typeof body.amountCents === 'number' && body.amountCents > 0
      ? Math.round(body.amountCents)
      : parseCurrencyToCents(String(body.amountText ?? '0'));

  if (amountCents <= 0) {
    return NextResponse.json({ ok: false, error: 'Valor inválido.' }, { status: 400 });
  }

  const expenseType = body.expenseType === 'individual' ? 'individual' : 'collective';
  const paidByUserId =
    typeof body.paidByUserId === 'string' && body.paidByUserId.trim()
      ? body.paidByUserId.trim()
      : auth.user.id;
  const beneficiaryUserId =
    typeof body.beneficiaryUserId === 'string' && body.beneficiaryUserId.trim()
      ? body.beneficiaryUserId.trim()
      : null;
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim() : 'casa';
  const expenseDate =
    typeof body.expenseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expenseDate)
      ? body.expenseDate
      : getLogicalDate(new Date());
  const notes = typeof body.notes === 'string' ? body.notes : '';
  const mirrorToFinance = body.mirrorToFinance === true;

  let linkedFinanceTxId: string | null = null;
  let mirroredAmountCents = 0;

  if (mirrorToFinance) {
    const [residents, defaultAcc] = await Promise.all([
      getActiveHouseholdResidents(auth.db),
      auth.db
        .prepare(
          `SELECT id FROM finance_accounts
            WHERE user_id = ? AND is_archived = 0
            ORDER BY CASE account_type WHEN 'checking' THEN 0 WHEN 'cash' THEN 1 ELSE 2 END, created_at ASC
            LIMIT 1`
        )
        .bind(auth.user.id)
        .first<{ id: string }>()
        .catch(() => null),
    ]);

    const memberCount = Math.max(1, residents.length);
    const shareCents = computePersonalMirrorShareCents({
      amountCents,
      expenseType,
      householdMemberCount: memberCount,
      paidByUserId,
      beneficiaryUserId,
      currentUserId: auth.user.id,
    });

    if (shareCents > 0 && defaultAcc?.id) {
      const txId = createId('ftx');
      const nowIso = new Date().toISOString();
      await auth.db
        .prepare(
          `INSERT INTO finance_transactions
             (id, user_id, account_id, tx_type, title, category, amount_cents, tx_date, status, is_household, split_count, notes, deleted_at, created_at, updated_at)
           VALUES (?, ?, ?, 'expense', ?, ?, ?, ?, 'paid', 1, ?, ?, NULL, ?, ?)`
        )
        .bind(
          txId,
          auth.user.id,
          defaultAcc.id,
          `[Casa] ${description}`.slice(0, 140),
          category.slice(0, 40),
          shareCents,
          expenseDate,
          expenseType === 'collective' ? memberCount : 1,
          notes ? `${notes} (espelhado da Inara)`.slice(0, 400) : 'Espelhado de Finanças da Casa (Inara)',
          nowIso,
          nowIso
        )
        .run();
      linkedFinanceTxId = txId;
      mirroredAmountCents = shareCents;
    }
  }

  const id = await createHouseExpense(auth.db, {
    description,
    amountCents,
    expenseType,
    paidByUserId,
    beneficiaryUserId,
    category,
    expenseDate,
    notes,
    linkedFinanceTxId,
  });

  return NextResponse.json(
    { ok: true, id, linkedFinanceTxId, mirroredAmountCents },
    { status: 201 }
  );
}
