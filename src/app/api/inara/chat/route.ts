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

  const env = await getWorkerEnv();
  const runtimeEnv = {
    ...env,
    DB: auth.db,
    GEMINI_API_KEY: env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY,
    GEMINI_MODEL: env.GEMINI_MODEL ?? process.env.GEMINI_MODEL,
    GEMINI_MODEL_LITE: env.GEMINI_MODEL_LITE ?? process.env.GEMINI_MODEL_LITE,
    AI_FEATURES_ENABLED: env.AI_FEATURES_ENABLED ?? process.env.AI_FEATURES_ENABLED,
  };

  const turn = await runUnifiedInaraChatTurn({
    env: runtimeEnv,
    db: auth.db,
    resident: {
      userId: auth.user.id,
      displayName: auth.user.displayName,
      aiEnabled: auth.user.aiEnabled,
      aiDailyLimit: auth.user.aiDailyLimit,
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
