import { NextResponse } from 'next/server';
import { getAiPublicStatus } from '@/core/ai/geminiClient';
import { requireAuth } from '@/core/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: false });
  if (!auth.ok) return auth.response;

  const status = await getAiPublicStatus();
  return NextResponse.json(status, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
