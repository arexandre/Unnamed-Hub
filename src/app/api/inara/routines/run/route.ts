import { NextResponse } from 'next/server';
import { getWorkerEnv } from '@/core/db/d1';
import { requireAuth } from '@/core/auth/serverAuth';
import { canAccessInaraFullApi } from '@/core/auth/permissions';
import { runSingleInaraRoutine, type InaraRoutineKey } from '@/core/inara/routines';

export const dynamic = 'force-dynamic';

const VALID_BUILTIN_KEYS = new Set<string>([
  'bom_dia',
  'boa_noite',
  'ociosidade',
  'cobranca',
  'despensa_alertas',
  'garbage_collector',
]);

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) return auth.response;

  if (!canAccessInaraFullApi(auth.user)) {
    return NextResponse.json(
      { ok: false, error: 'Apenas moradores completos da casa podem disparar rotinas.' },
      { status: 403 }
    );
  }

  let body: { routineKey?: string } = {};
  try {
    body = (await request.json()) as { routineKey?: string };
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const key = String(body.routineKey ?? '').trim() as InaraRoutineKey;
  if (!VALID_BUILTIN_KEYS.has(key) && !key.startsWith('custom_')) {
    return NextResponse.json({ ok: false, error: 'Rotina inválida.' }, { status: 400 });
  }

  const env = await getWorkerEnv();
  const runtimeEnv = {
    ...env,
    DB: auth.db,
    TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN ?? process.env.TELEGRAM_BOT_TOKEN,
    GEMINI_API_KEY: env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY,
    AI_FEATURES_ENABLED: env.AI_FEATURES_ENABLED ?? process.env.AI_FEATURES_ENABLED,
  };

  const result = await runSingleInaraRoutine(runtimeEnv, key, { force: true });
  return NextResponse.json(result);
}
