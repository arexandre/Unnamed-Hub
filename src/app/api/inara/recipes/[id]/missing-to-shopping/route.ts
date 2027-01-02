import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import {
  addItemsToShoppingNoDuplicate,
  listEvaluatedRecipes,
} from '@/core/inara/pantryRecipesRepo';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { servingsMultiplier?: number };
  const mult =
    typeof body.servingsMultiplier === 'number' && body.servingsMultiplier > 0
      ? body.servingsMultiplier
      : 1;

  const recipes = await listEvaluatedRecipes(auth.db, getLogicalDate(new Date()), mult);
  const recipe = recipes.find((r) => r.id === id);
  if (!recipe) {
    return NextResponse.json({ ok: false, error: 'Receita não encontrada.' }, { status: 404 });
  }

  const missing = recipe.ingredients.filter((i) => i.status !== 'available');
  const added = await addItemsToShoppingNoDuplicate(
    auth.db,
    auth.user.id,
    missing.map((m) => ({
      name: m.ingredientName,
      category: 'mercado',
      quantity: `${m.requiredQuantity} ${m.unit}`,
      urgency: 'Normal',
    }))
  );

  return NextResponse.json({ ok: true, ...added });
}
