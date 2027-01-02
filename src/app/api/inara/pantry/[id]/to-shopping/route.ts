import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { addItemsToShoppingNoDuplicate } from '@/core/inara/pantryRecipesRepo';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const row = await auth.db
    .prepare(
      `SELECT name, category, unit FROM inara_pantry_items WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .first<{ name: string; category: string; unit: string }>();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }

  const res = await addItemsToShoppingNoDuplicate(auth.db, auth.user.id, [
    {
      name: row.name,
      category: row.category === 'limpeza' ? 'limpeza' : 'mercado',
      urgency: 'Normal',
    },
  ]);

  return NextResponse.json({
    ok: true,
    added: res.addedNames.length > 0,
    skipped: res.skippedNames.length > 0,
  });
}
