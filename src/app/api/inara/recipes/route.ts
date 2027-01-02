import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import {
  createRecipeWithIngredients,
  listEvaluatedRecipes,
} from '@/core/inara/pantryRecipesRepo';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const multParam = Number(url.searchParams.get('multiplier') ?? '1');
  const mult = Number.isFinite(multParam) && multParam > 0 ? multParam : 1;

  const recipes = await listEvaluatedRecipes(auth.db, getLogicalDate(new Date()), mult);
  return NextResponse.json({ ok: true, recipes });
}

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.title !== 'string' || !body.title.trim()) {
    return NextResponse.json({ ok: false, error: 'Título obrigatório.' }, { status: 400 });
  }

  const rawIngredients = Array.isArray(body.ingredients) ? body.ingredients : [];
  const ingredients = rawIngredients
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
    .map((i) => ({
      pantryItemId: typeof i.pantryItemId === 'string' ? i.pantryItemId : null,
      ingredientName: String(i.ingredientName ?? ''),
      quantity: typeof i.quantity === 'number' ? i.quantity : 1,
      unit: typeof i.unit === 'string' ? i.unit : 'un',
    }));

  const id = await createRecipeWithIngredients(auth.db, auth.user.id, {
    title: body.title,
    servings: typeof body.servings === 'number' ? body.servings : 2,
    prepMinutes: typeof body.prepMinutes === 'number' ? body.prepMinutes : 20,
    stepsMd: typeof body.stepsMd === 'string' ? body.stepsMd : '',
    tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
    ingredients,
  });

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
