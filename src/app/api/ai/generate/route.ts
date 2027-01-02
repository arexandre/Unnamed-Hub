import { NextResponse } from 'next/server';
import {
  filterSuggestionsByAvailability,
  parseGeminiStructuredJson,
  type AiFeatureKey,
} from '@/core/ai/config';
import { buildLiveAiContext } from '@/core/ai/contextBuilder';
import {
  executeTrackedGeminiCall,
  GeminiClientError,
} from '@/core/ai/geminiClient';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

const VALID_FEATURES = new Set<AiFeatureKey>([
  'daily_briefing',
  'weekly_review',
  'custom_check',
]);

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request);
  if (!auth.ok) return auth.response;

  if (!auth.user.aiEnabled) {
    return NextResponse.json(
      { ok: false, error: 'A Central da IA não está habilitada para esta conta.' },
      { status: 403 }
    );
  }

  let body: { featureKey?: unknown; customFocus?: unknown } = {};
  try {
    body = (await request.json()) as { featureKey?: unknown; customFocus?: unknown };
  } catch {
    body = {};
  }

  const featureRaw =
    typeof body.featureKey === 'string' ? body.featureKey.trim() : 'daily_briefing';
  const featureKey: AiFeatureKey = VALID_FEATURES.has(featureRaw as AiFeatureKey)
    ? (featureRaw as AiFeatureKey)
    : 'daily_briefing';

  const customFocus =
    typeof body.customFocus === 'string' ? body.customFocus.trim().slice(0, 220) : '';

  const tier = featureKey === 'weekly_review' ? 'default' : 'lite';

  const ctx = await buildLiveAiContext(auth.db, auth.user, featureKey);
  const finalPrompt = customFocus
    ? `${ctx.prompt}\nFOCO SOLICITADO: ${customFocus}`
    : ctx.prompt;

  try {
    const result = await executeTrackedGeminiCall({
      db: auth.db,
      user: auth.user,
      featureKey,
      prompt: finalPrompt,
      systemInstruction: ctx.systemInstruction,
      tier,
      temperature: 0.4,
      structuredJson: true,
    });

    const parsed = parseGeminiStructuredJson(result.text);
    const { kept, blockedCount } = filterSuggestionsByAvailability(
      parsed.suggestions,
      ctx.availability.status
    );

    const nowIso = new Date().toISOString();
    const inserted: Array<{
      id: string;
      suggestionType: string;
      title: string;
      description: string;
      payloadJson: string;
      status: string;
      createdAt: string;
    }> = [];

    for (const s of kept) {
      const id = createId('sug');
      const payloadJson = JSON.stringify({
        moduleKey: s.moduleKey,
        rationale: s.rationale,
        actionKind: s.actionKind,
        actionPayload: s.actionPayload,
        featureKey,
        generatedByModel: result.model,
      });

      await auth.db
        .prepare(
          `INSERT INTO ai_suggestions
             (id, user_id, suggestion_type, title, description, payload_json, status, created_at, resolved_at)
           VALUES (?, ?, 'mission', ?, ?, ?, 'pending', ?, NULL)`
        )
        .bind(id, auth.user.id, s.title, s.rationale, payloadJson, nowIso)
        .run();

      inserted.push({
        id,
        suggestionType: 'mission',
        title: s.title,
        description: s.rationale,
        payloadJson,
        status: 'pending',
        createdAt: nowIso,
      });
    }

    return NextResponse.json({
      ok: true,
      briefing: {
        featureKey,
        headline: parsed.headline,
        summary: parsed.summary,
        model: result.model,
        latencyMs: result.latencyMs,
        blockedByAvailability: blockedCount,
        availabilityStatus: ctx.availability.status,
        availabilityLabel: ctx.availability.label,
      },
      suggestions: inserted,
      quota: {
        usedToday: result.usedToday,
        effectiveLimit: result.effectiveLimit,
        remaining: result.remaining,
      },
    });
  } catch (err) {
    if (err instanceof GeminiClientError) {
      const status =
        err.code === 'QUOTA_EXCEEDED'
          ? 429
          : err.code === 'AI_MASTER_PAUSED' ||
            err.code === 'AI_DISABLED' ||
            err.code === 'AI_NOT_CONFIGURED'
          ? 503
          : err.code === 'USER_AI_DISABLED'
          ? 403
          : 502;
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status }
      );
    }
    return NextResponse.json(
      { ok: false, error: 'Não foi possível gerar o resumo agora. Tente novamente em instantes.' },
      { status: 502 }
    );
  }
}
