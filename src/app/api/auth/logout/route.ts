import { NextResponse } from 'next/server';
import { buildSessionCookieHeader, isHttpsRequest } from '@/core/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true });
  response.headers.set(
    'Set-Cookie',
    buildSessionCookieHeader('', { secure: isHttpsRequest(request), maxAge: 0 })
  );
  return response;
}
