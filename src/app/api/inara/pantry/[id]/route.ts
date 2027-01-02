import { NextResponse } from 'next/server';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import {
  softDeletePantryItem,
  updatePantryItem,
} from '@/core/inara/pantryRecipesRepo';
import type { PantryLocation } from '@/core/inara/pantryEngine';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const item = await updatePantryItem(auth.db, auth.user.id, id, {
    name: typeof body.name === 'string' ? body.name : undefined,
    category: typeof body.category === 'string' ? body.category : undefined,
    location: typeof body.location === 'string' ? (body.location as PantryLocation) : undefined,
    quantity: typeof body.quantity === 'number' ? body.quantity : undefined,
    deltaQty: typeof body.deltaQty === 'number' ? body.deltaQty : undefined,
    unit: typeof body.unit === 'string' ? body.unit : undefined,
    minQuantity: typeof body.minQuantity === 'number' ? body.minQuantity : undefined,
    expiresAt:
      body.expiresAt === null || typeof body.expiresAt === 'string' ? body.expiresAt : undefined,
    openedAt:
      body.openedAt === null || typeof body.openedAt === 'string' ? body.openedAt : undefined,
    openShelfLifeDays:
      body.openShelfLifeDays === null || typeof body.openShelfLifeDays === 'number'
        ? body.openShelfLifeDays
        : undefined,
    notes: typeof body.notes === 'string' ? body.notes : undefined,
  });

  if (!item) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, item });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const deleted = await softDeletePantryItem(auth.db, id);
  if (!deleted) {
    return NextResponse.json({ ok: false, error: 'Item não encontrado.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
