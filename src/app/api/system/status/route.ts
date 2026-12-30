import { NextResponse } from 'next/server';
import { getAiPublicStatus } from '@/core/ai/geminiClient';

export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await getAiPublicStatus();
  return NextResponse.json(status, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
