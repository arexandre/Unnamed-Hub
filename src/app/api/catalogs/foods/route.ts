import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { saveFoodToCatalog, searchFoodsCatalog } from '@/core/catalogs/catalogService';
import { searchOpenFoodFacts } from '@/core/catalogs/externalApis';
import { sanitizeCatalogQuery } from '@/core/catalogs/normalize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const q = sanitizeCatalogQuery(url.searchParams.get('q') ?? '', 100);
  const category = sanitizeCatalogQuery(url.searchParams.get('category') ?? '', 40);
  const includeExternal = url.searchParams.get('includeExternal') === '1';

  const local = await searchFoodsCatalog(auth.db, auth.user.id, q, category, 25);

  if (!includeExternal || !q) {
    return NextResponse.json({ ok: true, items: local, external: [] });
  }

  const externalRaw = await searchOpenFoodFacts(q);
  const localIds = new Set(local.map((item) => item.id));
  const localBarcodes = new Set(local.map((item) => item.barcode).filter(Boolean));
  const external = externalRaw.filter(
    (item) => !localIds.has(item.id) && (!item.barcode || !localBarcodes.has(item.barcode))
  );

  return NextResponse.json({ ok: true, items: local, external });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    source?: 'open_food_facts' | 'custom';
    barcode?: string | null;
    name?: string;
    brand?: string;
    category?: string;
    kcalPer100g?: number;
    proteinGPer100g?: number;
    carbsGPer100g?: number;
    fatGPer100g?: number;
    fiberGPer100g?: number;
    sodiumMgPer100g?: number;
    servingLabel?: string;
    servingGrams?: number;
  } | null;

  if (!body || !body.name || !body.name.trim()) {
    return NextResponse.json({ ok: false, error: 'Nome do alimento é obrigatório.' }, { status: 400 });
  }

  const saved = await saveFoodToCatalog(auth.db, auth.user.id, {
    id: body.id,
    source: body.source === 'open_food_facts' ? 'open_food_facts' : 'custom',
    barcode: body.barcode ?? null,
    name: body.name,
    brand: body.brand,
    category: body.category,
    kcalPer100g: Number(body.kcalPer100g) || 0,
    proteinGPer100g: Number(body.proteinGPer100g) || 0,
    carbsGPer100g: Number(body.carbsGPer100g) || 0,
    fatGPer100g: Number(body.fatGPer100g) || 0,
    fiberGPer100g: Number(body.fiberGPer100g) || 0,
    sodiumMgPer100g: Number(body.sodiumMgPer100g) || 0,
    servingLabel: body.servingLabel,
    servingGrams: Number(body.servingGrams) || 100,
  });

  return NextResponse.json({ ok: true, item: saved }, { status: 201 });
}
