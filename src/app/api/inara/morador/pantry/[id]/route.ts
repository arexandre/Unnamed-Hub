import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { updatePantryItem } from '@/core/inara/pantryRecipesRepo';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'resident');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const item = await updatePantryItem(auth.db, auth.user.id, id, {
    deltaQty: typeof body.deltaQty === 'number' ? body.deltaQty : undefined,
    openedAt:
      body.openedAt === null || typeof body.openedAt === 'string' ? body.openedAt : undefined,
    openShelfLifeDays:
      body.openShelfLifeDays === null || typeof body.openShelfLifeDays === 'number'
        ? body.openShelfLifeDays
        : undefined,
  });

  if (!item) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item });
}
