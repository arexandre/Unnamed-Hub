import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { createPantryItem, listPantryItems } from '@/core/inara/pantryRecipesRepo';
import type { PantryLocation } from '@/core/inara/pantryEngine';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;
  const items = await listPantryItems(auth.db);
  return NextResponse.json({ ok: true, items });
}

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    return NextResponse.json({ ok: false, error: 'Nome obrigatório.' }, { status: 400 });
  }

  const item = await createPantryItem(auth.db, auth.user.id, {
    name: body.name,
    category: typeof body.category === 'string' ? body.category : 'despensa',
    location: typeof body.location === 'string' ? (body.location as PantryLocation) : 'armario',
    quantity: typeof body.quantity === 'number' ? body.quantity : 1,
    unit: typeof body.unit === 'string' ? body.unit : 'un',
    minQuantity: typeof body.minQuantity === 'number' ? body.minQuantity : 0,
    expiresAt: typeof body.expiresAt === 'string' && body.expiresAt ? body.expiresAt : null,
    openedAt: typeof body.openedAt === 'string' && body.openedAt ? body.openedAt : null,
    openShelfLifeDays:
      typeof body.openShelfLifeDays === 'number' ? body.openShelfLifeDays : null,
    notes: typeof body.notes === 'string' ? body.notes : '',
  });

  return NextResponse.json({ ok: true, item }, { status: 201 });
}
