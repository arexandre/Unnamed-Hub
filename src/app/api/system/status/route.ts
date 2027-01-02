import { NextResponse } from 'next/server';
import { readServerAiConfig } from '@/core/ai/geminiClient';
import { requireAuth } from '@/core/auth/serverAuth';
import { loadSystemPolicies } from '@/core/db/policiesService';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { allowRestricted: false });
  if (!auth.ok) return auth.response;

  const [config, policies] = await Promise.all([
    readServerAiConfig(),
    loadSystemPolicies(auth.db),
  ]);

  const effectiveEnabled =
    config.aiEnabled && config.aiConfigured && policies.ai_master_enabled;

  if (auth.user.role === 'admin') {
    return NextResponse.json(
      {
        ok: true,
        aiConfigured: config.aiConfigured,
        aiEnabled: effectiveEnabled,
        aiMasterEnabled: policies.ai_master_enabled,
        aiHeartbeatEnabled: policies.ai_heartbeat_enabled,
        dailyLimitPerUser: policies.ai_daily_limit_per_user,
        defaultModel: config.defaultModel,
        liteModel: config.liteModel,
        ai: {
          enabledFlag: config.aiEnabled,
          geminiKeyConfigured: config.aiConfigured,
        },
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      aiConfigured: config.aiConfigured,
      aiEnabled: effectiveEnabled,
      aiMasterEnabled: policies.ai_master_enabled,
      dailyLimitPerUser:
        auth.user.aiDailyLimit > 0
          ? Math.min(auth.user.aiDailyLimit, policies.ai_daily_limit_per_user)
          : policies.ai_daily_limit_per_user,
      defaultModel: config.defaultModel,
      liteModel: config.liteModel,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
