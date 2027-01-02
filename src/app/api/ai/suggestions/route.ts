import { NextResponse } from 'next/server';
import { countUserAiCallsToday, readServerAiConfig } from '@/core/ai/geminiClient';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { loadSystemPolicies } from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  const [res, usedToday, policies, config] = await Promise.all([
    auth.db
      .prepare(
        `SELECT id, user_id, suggestion_type, title, description, payload_json, status, created_at, resolved_at
           FROM ai_suggestions
          WHERE user_id = ?
          ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
          LIMIT 50`
      )
      .bind(auth.user.id)
      .all(),
    countUserAiCallsToday(auth.db, auth.user.id),
    loadSystemPolicies(auth.db),
    readServerAiConfig(),
  ]);

  const effectiveLimit =
    auth.user.aiDailyLimit > 0
      ? Math.min(auth.user.aiDailyLimit, policies.ai_daily_limit_per_user)
      : policies.ai_daily_limit_per_user;

  const suggestions = (res.results ?? []).map((row: Record<string, unknown>) => ({
    id: row.id,
    suggestionType: row.suggestion_type,
    title: row.title,
    description: row.description,
    payloadJson: row.payload_json,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  }));

  return NextResponse.json({
    ok: true,
    suggestions,
    quota: {
      usedToday,
      effectiveLimit,
      remaining: Math.max(0, effectiveLimit - usedToday),
    },
    aiReady: config.aiEnabled && config.aiConfigured && policies.ai_master_enabled,
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    { ok: false, error: 'Use POST /api/ai/generate para gerar novas sugestões.' },
    { status: 400 }
  );
}
