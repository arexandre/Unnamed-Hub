import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { normalizeFinanceCategory } from '@/core/finances/money';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  let body: { category?: unknown; monthlyLimitCents?: unknown };
  try {
    body = (await request.json()) as { category?: unknown; monthlyLimitCents?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const category = normalizeFinanceCategory(
    typeof body.category === 'string' ? body.category : ''
  );
  const monthlyLimitCents = Math.max(0, Math.round(Number(body.monthlyLimitCents ?? 0)));

  if (!category || !Number.isFinite(monthlyLimitCents)) {
    return NextResponse.json(
      { ok: false, error: 'Categoria e teto mensal válidos são obrigatórios.' },
      { status: 400 }
    );
  }

  const id = createId('fbud');
  const nowIso = new Date().toISOString();

  await auth.db
    .prepare(
      `INSERT INTO finance_budgets (id, user_id, category, monthly_limit_cents, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, category) DO UPDATE SET
         monthly_limit_cents = excluded.monthly_limit_cents,
         updated_at = excluded.updated_at`
    )
    .bind(id, auth.user.id, category, monthlyLimitCents, nowIso)
    .run();

  return NextResponse.json({
    ok: true,
    budget: { category, monthlyLimitCents, updatedAt: nowIso },
  });
}

export async function DELETE(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'financas' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const categoryParam = url.searchParams.get('category') ?? '';
  const category = normalizeFinanceCategory(categoryParam);

  await auth.db
    .prepare('DELETE FROM finance_budgets WHERE user_id = ? AND category = ?')
    .bind(auth.user.id, category)
    .run();

  return NextResponse.json({ ok: true, category });
}
