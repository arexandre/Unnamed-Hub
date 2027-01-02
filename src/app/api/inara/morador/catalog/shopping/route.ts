import { NextResponse } from 'next/server';
import { canAccessInaraResidentApi } from '@/core/auth/permissions';
import { requireAuth } from '@/core/auth/serverAuth';
import { searchShoppingCatalog } from '@/core/catalogs/catalogService';
import { sanitizeCatalogQuery } from '@/core/catalogs/normalize';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true, blockAdmin: true });
  if (!auth.ok) return auth.response;
  if (!canAccessInaraResidentApi(auth.user)) {
    return NextResponse.json({ ok: false, error: 'Acesso negado.' }, { status: 403 });
  }

  const url = new URL(request.url);
  const q = sanitizeCatalogQuery(url.searchParams.get('q') ?? '', 100);
  const category = sanitizeCatalogQuery(url.searchParams.get('category') ?? '', 40);

  const items = await searchShoppingCatalog(auth.db, q, category, 25);
  return NextResponse.json({ ok: true, items });
}
