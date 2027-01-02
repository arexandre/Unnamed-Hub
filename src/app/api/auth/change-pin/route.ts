import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { hashPin, validatePinForRole, verifyPin } from '@/core/auth/pinHash';
import type { D1AuthRole } from '@/core/auth/d1AuthRules';
import { loadSystemPolicies } from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: true });
  if (!auth.ok) return auth.response;

  let body: { currentPin?: unknown; newPin?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'Requisição inválida.' }, { status: 400 });
  }

  const currentPin = typeof body.currentPin === 'string' ? body.currentPin.trim() : '';
  const newPin = typeof body.newPin === 'string' ? body.newPin.trim() : '';

  if (!currentPin || !newPin) {
    return NextResponse.json(
      { ok: false, error: 'Informe o PIN atual e o novo PIN.' },
      { status: 400 }
    );
  }

  const account = await auth.db
    .prepare(
      `SELECT id, role, pin_hash, is_active
         FROM auth_users
        WHERE id = ?`
    )
    .bind(auth.user.id)
    .first<{ id: string; role: D1AuthRole; pin_hash: string; is_active: number }>();

  if (!account || account.is_active !== 1) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Sua conta ainda é gerenciada via bootstrap do servidor (env). Peça ao admin para criá-la no banco.',
      },
      { status: 400 }
    );
  }

  const currentValid = await verifyPin(currentPin, account.pin_hash);
  if (!currentValid) {
    return NextResponse.json(
      { ok: false, error: 'PIN atual incorreto.' },
      { status: 401 }
    );
  }

  const policies = await loadSystemPolicies(auth.db);
  const pinRule = validatePinForRole(
    newPin,
    account.role,
    account.role === 'admin' ? policies.minPinAdmin : policies.minPinUser
  );
  if (!pinRule.valid) {
    return NextResponse.json(
      { ok: false, error: pinRule.reason ?? 'Novo PIN inválido.' },
      { status: 400 }
    );
  }

  const newPinHash = await hashPin(newPin);
  await auth.db
    .prepare(
      `UPDATE auth_users
          SET pin_hash = ?, updated_at = ?
        WHERE id = ?`
    )
    .bind(newPinHash, new Date().toISOString(), account.id)
    .run();

  return NextResponse.json({ ok: true });
}
