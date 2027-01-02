import { NextResponse } from 'next/server';
import {
  authorizeInaraV2,
  createHouseExpense,
  parseCurrencyToCents,
} from '@/core/inara/inaraV2Handlers';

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

  const id = await createHouseExpense(auth.db, {
    description,
    amountCents,
    expenseType,
    paidByUserId,
    beneficiaryUserId,
    category: typeof body.category === 'string' ? body.category : 'casa',
    expenseDate: typeof body.expenseDate === 'string' ? body.expenseDate : undefined,
    notes: typeof body.notes === 'string' ? body.notes : '',
  });

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
