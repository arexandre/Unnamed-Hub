import { NextResponse } from 'next/server';
import { getWorkerEnv } from '@/core/db/d1';
import { authorizeInaraV2 } from '@/core/inara/inaraV2Handlers';
import { runUnifiedInaraChatTurn } from '@/core/inara/chatEngine';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const [historyRes, pendingRes] = await Promise.all([
    auth.db
      .prepare(
        `SELECT id, channel, role, content, created_at
           FROM inara_chat_history
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 40`
      )
      .bind(auth.user.id)
      .all<{
        id: string;
        channel: string;
        role: 'user' | 'assistant';
        content: string;
        created_at: string;
      }>(),
    auth.db
      .prepare(
        `SELECT id, intent, summary_text, status, expires_at, created_at
           FROM inara_pending_actions
          WHERE user_id = ?
            AND status = 'pending'
            AND expires_at > ?
          ORDER BY created_at DESC
          LIMIT 10`
      )
      .bind(auth.user.id, new Date().toISOString())
      .all<{
        id: string;
        intent: string;
        summary_text: string;
        status: string;
        expires_at: string;
        created_at: string;
      }>(),
  ]);

  return NextResponse.json({
    ok: true,
    history: [...(historyRes.results ?? [])].reverse(),
    pendingActions: pendingRes.results ?? [],
  });
}

export async function POST(request: Request) {
  const auth = await authorizeInaraV2(request, 'full');
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { message?: string } | null;
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return NextResponse.json({ ok: false, error: 'Mensagem obrigatória.' }, { status: 400 });
  }

  const stats = await auth.db
    .prepare(
      `SELECT COALESCE(personal_context, '') AS personal_context,
              COALESCE(food_restrictions, '') AS food_restrictions
         FROM inara_resident_stats
        WHERE user_id = ?`
    )
    .bind(auth.user.id)
    .first<{ personal_context: string; food_restrictions: string }>()
    .catch(() => null);

  let effectiveAiEnabled = auth.user.aiEnabled;
  let effectiveAiDailyLimit = auth.user.aiDailyLimit;
  if (auth.user.role === 'full_user' && !effectiveAiEnabled && effectiveAiDailyLimit === 0) {
    // Auto-heal legacy full_user rows that were initialized with (0, 0) before Sprint 10C
    await auth.db
      .prepare(
        `UPDATE users
            SET ai_enabled = 1, ai_daily_limit = 25, updated_at = ?
          WHERE id = ? AND role = 'full_user' AND ai_enabled = 0 AND ai_daily_limit = 0`
      )
      .bind(new Date().toISOString(), auth.user.id)
      .run()
      .catch(() => null);
    effectiveAiEnabled = true;
    effectiveAiDailyLimit = 25;
  }

  const env = await getWorkerEnv();
  const readEnv = (k: keyof typeof env) => {
    const cfVal = env[k];
    if (typeof cfVal === 'string' && cfVal.trim()) return cfVal.trim();
    const pVal = process.env[k as string];
    return typeof pVal === 'string' && pVal.trim() ? pVal.trim() : undefined;
  };
  const runtimeEnv = {
    ...env,
    DB: auth.db,
    GEMINI_API_KEY: readEnv('GEMINI_API_KEY'),
    GEMINI_MODEL: readEnv('GEMINI_MODEL'),
    GEMINI_MODEL_LITE: readEnv('GEMINI_MODEL_LITE'),
    AI_FEATURES_ENABLED: readEnv('AI_FEATURES_ENABLED'),
  };

  const turn = await runUnifiedInaraChatTurn({
    env: runtimeEnv,
    db: auth.db,
    resident: {
      userId: auth.user.id,
      displayName: auth.user.displayName,
      aiEnabled: effectiveAiEnabled,
      aiDailyLimit: effectiveAiDailyLimit,
      personalContext: stats?.personal_context ?? '',
      foodRestrictions: stats?.food_restrictions ?? '',
    },
    channel: 'web',
    promptText: message,
  });

  if (!turn.ok) {
    return NextResponse.json({ ok: false, error: turn.error }, { status: 422 });
  }

  return NextResponse.json({
    ok: true,
    reply: turn.fullReply,
    pendingConfirmations: turn.pendingConfirmations,
  });
}
