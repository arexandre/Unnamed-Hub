import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadSystemPolicies, saveSystemPolicies } from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const policies = await loadSystemPolicies(auth.db);
  return NextResponse.json({ ok: true, policies });
}

export async function PATCH(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const current = await loadSystemPolicies(auth.db);
  const next = await saveSystemPolicies(
    auth.db,
    {
      ...current,
      ...(body.policies && typeof body.policies === 'object' ? body.policies : body),
    },
    auth.user.id
  );

  return NextResponse.json({ ok: true, policies: next });
}
