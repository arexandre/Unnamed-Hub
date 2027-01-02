import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { cookRecipeTransactional } from '@/core/inara/pantryRecipesRepo';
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

  const result = await cookRecipeTransactional(
    auth.db,
    auth.user.id,
    id,
    mult,
    getLogicalDate(new Date())
  );

  return NextResponse.json(result);
}
