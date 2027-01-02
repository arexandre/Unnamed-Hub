import { NextResponse } from 'next/server';
import { getTodayUtcStartIso, readServerAiConfig } from '@/core/ai/geminiClient';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadSystemPolicies } from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const todayStartIso = getTodayUtcStartIso();

  const [config, policies, statsRow, perUserRes, logsRes] = await Promise.all([
    readServerAiConfig(),
    loadSystemPolicies(auth.db),
    auth.db
      .prepare(
        `SELECT
           COUNT(*) AS totalCalls,
           SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS okCalls,
           SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errorCalls,
           SUM(CASE WHEN status = 'quota_blocked' THEN 1 ELSE 0 END) AS quotaBlocked,
           COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
           COALESCE(SUM(output_tokens), 0) AS outputTokens,
           COALESCE(AVG(CASE WHEN status = 'ok' AND latency_ms > 0 THEN latency_ms END), 0) AS avgLatencyMs
         FROM ai_usage_logs
         WHERE created_at >= ?`
      )
      .bind(todayStartIso)
      .first<{
        totalCalls: number;
        okCalls: number;
        errorCalls: number;
        quotaBlocked: number;
        promptTokens: number;
        outputTokens: number;
        avgLatencyMs: number;
      }>()
      .catch(() => null),
    auth.db
      .prepare(
        `SELECT l.user_id, COALESCE(u.username, l.user_id) AS username,
                COUNT(*) AS calls_today,
                COALESCE(SUM(l.prompt_tokens + l.output_tokens), 0) AS tokens_today
           FROM ai_usage_logs l
           LEFT JOIN users u ON u.id = l.user_id
          WHERE l.created_at >= ? AND l.status = 'ok'
          GROUP BY l.user_id, u.username
          ORDER BY calls_today DESC
          LIMIT 20`
      )
      .bind(todayStartIso)
      .all<{
        user_id: string;
        username: string;
        calls_today: number;
        tokens_today: number;
      }>()
      .catch(() => ({ results: [] })),
    auth.db
      .prepare(
        `SELECT l.id, l.user_id, COALESCE(u.username, l.user_id) AS username,
                l.feature_key, l.model_name, l.status, l.prompt_tokens, l.output_tokens,
                l.latency_ms, l.error_message, l.created_at
           FROM ai_usage_logs l
           LEFT JOIN users u ON u.id = l.user_id
          ORDER BY l.created_at DESC
          LIMIT 40`
      )
      .all<{
        id: string;
        user_id: string;
        username: string;
        feature_key: string;
        model_name: string;
        status: 'ok' | 'error' | 'quota_blocked';
        prompt_tokens: number;
        output_tokens: number;
        latency_ms: number;
        error_message: string;
        created_at: string;
      }>()
      .catch(() => ({ results: [] })),
  ]);

  return NextResponse.json({
    ok: true,
    policies: {
      ai_master_enabled: policies.ai_master_enabled,
      ai_daily_limit_per_user: policies.ai_daily_limit_per_user,
      ai_heartbeat_enabled: policies.ai_heartbeat_enabled,
    },
    envStatus: {
      aiFeaturesEnabled: config.aiEnabled,
      geminiKeyConfigured: config.aiConfigured,
      defaultModel: config.defaultModel,
      liteModel: config.liteModel,
    },
    metricsToday: {
      totalCalls: Number(statsRow?.totalCalls ?? 0),
      okCalls: Number(statsRow?.okCalls ?? 0),
      errorCalls: Number(statsRow?.errorCalls ?? 0),
      quotaBlocked: Number(statsRow?.quotaBlocked ?? 0),
      promptTokens: Number(statsRow?.promptTokens ?? 0),
      outputTokens: Number(statsRow?.outputTokens ?? 0),
      avgLatencyMs: Math.round(Number(statsRow?.avgLatencyMs ?? 0)),
    },
    perUserToday: (perUserRes.results ?? []).map((r) => ({
      userId: r.user_id,
      username: r.username,
      callsToday: Number(r.calls_today ?? 0),
      tokensToday: Number(r.tokens_today ?? 0),
    })),
    recentLogs: (logsRes.results ?? []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      username: r.username,
      featureKey: r.feature_key,
      modelName: r.model_name,
      status: r.status,
      promptTokens: Number(r.prompt_tokens ?? 0),
      outputTokens: Number(r.output_tokens ?? 0),
      latencyMs: Number(r.latency_ms ?? 0),
      errorMessage: r.error_message,
      createdAt: r.created_at,
    })),
  });
}
