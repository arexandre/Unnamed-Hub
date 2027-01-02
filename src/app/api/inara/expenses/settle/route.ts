import { NextResponse } from 'next/server';
import {
  authorizeInaraV2,
  settlePendingHouseExpenses,
} from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const result = await settlePendingHouseExpenses(auth.db);
  return NextResponse.json({ ok: true, ...result });
}
