import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { listPantryItems } from '@/core/inara/pantryRecipesRepo';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorizeInaraV2(request, 'resident');
  if (!auth.ok) return auth.response;
  const items = await listPantryItems(auth.db);
  return NextResponse.json({ ok: true, items });
}
