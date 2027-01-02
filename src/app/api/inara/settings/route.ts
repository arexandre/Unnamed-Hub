import { NextResponse } from 'next/server';
import { authorizeInaraV2, updateHouseSettings } from '@/core/inara/inaraV2Handlers';
import type { InaraPersonaMode } from '@/core/inara/personaPrompt';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const settings = await updateHouseSettings(auth.db, auth.user.id, {
    personaMode:
      typeof body.personaMode === 'string'
        ? (body.personaMode as InaraPersonaMode)
        : undefined,
    sarcasmLevel:
      typeof body.sarcasmLevel === 'number' ? body.sarcasmLevel : undefined,
    idleTimeMin: typeof body.idleTimeMin === 'number' ? body.idleTimeMin : undefined,
    houseAddress: typeof body.houseAddress === 'string' ? body.houseAddress : undefined,
    houseRules: typeof body.houseRules === 'string' ? body.houseRules : undefined,
    customPersonaNotes:
      typeof body.customPersonaNotes === 'string' ? body.customPersonaNotes : undefined,
  });

  return NextResponse.json({ ok: true, houseSettings: settings });
}
