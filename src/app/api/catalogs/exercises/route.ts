import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { searchExercisesCatalog } from '@/core/catalogs/catalogService';
import { sanitizeCatalogQuery } from '@/core/catalogs/normalize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const q = sanitizeCatalogQuery(url.searchParams.get('q') ?? '', 100);
  const muscleGroup = sanitizeCatalogQuery(url.searchParams.get('muscleGroup') ?? '', 40);

  const items = await searchExercisesCatalog(auth.db, q, muscleGroup, 40);
  return NextResponse.json({ ok: true, items });
}
