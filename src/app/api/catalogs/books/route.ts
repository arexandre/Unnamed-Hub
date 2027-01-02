import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { searchOpenLibraryBooks } from '@/core/catalogs/externalApis';
import { sanitizeCatalogQuery } from '@/core/catalogs/normalize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const q = sanitizeCatalogQuery(url.searchParams.get('q') ?? '', 120);
  if (!q) {
    return NextResponse.json({ ok: true, items: [] });
  }

  const items = await searchOpenLibraryBooks(q);
  return NextResponse.json({ ok: true, items });
}
