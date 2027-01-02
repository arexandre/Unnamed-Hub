import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const res = await auth.db
    .prepare(
      `UPDATE inara_house_expenses
          SET deleted_at = ?
        WHERE id = ? AND status = 'pending' AND deleted_at IS NULL`
    )
    .bind(new Date().toISOString(), id)
    .run();

  if (Number(res.meta?.changes ?? 0) === 0) {
    return NextResponse.json(
      { ok: false, error: 'Despesa não encontrada ou já quitada.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}
