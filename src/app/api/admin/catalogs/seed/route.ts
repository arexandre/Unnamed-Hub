import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { getCatalogCounts, seedCatalogs } from '@/core/catalogs/catalogService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const counts = await getCatalogCounts(auth.db);
  return NextResponse.json({ ok: true, counts });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const counts = await seedCatalogs(auth.db);
  return NextResponse.json({ ok: true, counts });
}
