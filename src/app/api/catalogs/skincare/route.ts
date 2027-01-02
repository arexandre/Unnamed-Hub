import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { saveSkincareToCatalog, searchSkincareCatalog } from '@/core/catalogs/catalogService';
import { searchOpenBeautyFacts } from '@/core/catalogs/externalApis';
import { sanitizeCatalogQuery } from '@/core/catalogs/normalize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const q = sanitizeCatalogQuery(url.searchParams.get('q') ?? '', 100);
  const includeExternal = url.searchParams.get('includeExternal') === '1';

  const local = await searchSkincareCatalog(auth.db, q, 25);

  if (!includeExternal || !q) {
    return NextResponse.json({ ok: true, items: local, external: [] });
  }

  const externalRaw = await searchOpenBeautyFacts(q);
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
    source?: 'open_beauty_facts' | 'custom';
    barcode?: string | null;
    name?: string;
    brand?: string;
    category?: string;
    bodyZone?: 'face' | 'body' | 'face_body' | 'targeted';
    volume?: string;
    bottleStyle?: 'dropper' | 'pump' | 'tube' | 'jar' | 'spray';
    accentColor?: string;
    keyActives?: string[];
    intensityLevel?: 1 | 2 | 3;
    turns?: Array<'day' | 'night'>;
    paoMonths?: 3 | 6 | 12;
    waitTimeSeconds?: number;
    inciRaw?: string;
  } | null;

  if (!body || !body.name || !body.name.trim()) {
    return NextResponse.json({ ok: false, error: 'Nome do produto é obrigatório.' }, { status: 400 });
  }

  const saved = await saveSkincareToCatalog(auth.db, {
    id: body.id,
    source: body.source === 'open_beauty_facts' ? 'open_beauty_facts' : 'custom',
    barcode: body.barcode ?? null,
    name: body.name,
    brand: body.brand,
    category: body.category,
    bodyZone: body.bodyZone,
    volume: body.volume,
    bottleStyle: body.bottleStyle,
    accentColor: body.accentColor,
    keyActives: body.keyActives,
    intensityLevel: body.intensityLevel,
    turns: body.turns,
    paoMonths: body.paoMonths,
    waitTimeSeconds: body.waitTimeSeconds,
    inciRaw: body.inciRaw,
  });

  return NextResponse.json({ ok: true, item: saved }, { status: 201 });
}
