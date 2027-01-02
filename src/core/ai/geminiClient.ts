import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createId } from '../id';
import type { D1Database } from '../db/d1';
import { loadSystemPolicies } from '../db/policiesService';
import {
  assertAiCallable,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_LITE,
  evaluateAiGate,
  FALLBACK_GEMINI_MODEL,
  formatFriendlyGeminiError,
  GEMINI_API_BASE,
  GeminiClientError,
  isGeminiModelNotFoundError,
  resolveAiConfigFromEnv,
  runGeminiWithModelFallback,
  sanitizeAiErrorMessage,
  toPublicAiStatus,
  type AiFeatureKey,
  type GeminiClientErrorCode,
  type PublicAiStatus,
  type ServerAiConfig,
} from './config';

export {
  assertAiCallable,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_LITE,
  evaluateAiGate,
  FALLBACK_GEMINI_MODEL,
  formatFriendlyGeminiError,
  GEMINI_API_BASE,
  GeminiClientError,
  isGeminiModelNotFoundError,
  resolveAiConfigFromEnv,
  runGeminiWithModelFallback,
  sanitizeAiErrorMessage,
  toPublicAiStatus,
  type AiFeatureKey,
  type GeminiClientErrorCode,
  type PublicAiStatus,
  type ServerAiConfig,
};

const REQUEST_TIMEOUT_MS = 20_000;

export interface GeminiInlineMedia {
  mimeType: string;
  base64Data: string;
}

export interface GeminiGenerateRequest {
  prompt: string;
  systemInstruction?: string;
  tier?: 'default' | 'lite';
  model?: string;
  temperature?: number;
  structuredJson?: boolean;
  inlineMedia?: GeminiInlineMedia;
  timeoutMs?: number;
}

export interface GeminiGenerateResponse {
  text: string;
  model: string;
  promptTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface TrackedGeminiResult extends GeminiGenerateResponse {
  usedToday: number;
  effectiveLimit: number;
  remaining: number;
}

export async function readServerAiConfig(
  overrideEnv?: Record<string, unknown>
): Promise<ServerAiConfig> {
  if (typeof window !== 'undefined') {
    throw new GeminiClientError(
      'CLIENT_RUNTIME_FORBIDDEN',
      'O cliente Gemini só pode ser executado no servidor.'
    );
  }

  let cfEnv: Record<string, unknown> = {};
  if (overrideEnv) {
    cfEnv = overrideEnv;
  } else {
    try {
      const context = await getCloudflareContext({ async: true });
      if (context?.env && typeof context.env === 'object') {
        cfEnv = context.env as unknown as Record<string, unknown>;
      }
    } catch {
      // Outside an active Cloudflare request context (e.g., local Node runtime).
    }
  }

  const processEnv: Record<string, unknown> =
    typeof process !== 'undefined' && process.env ? process.env : {};

  return resolveAiConfigFromEnv({
    GEMINI_API_KEY: cfEnv.GEMINI_API_KEY ?? processEnv.GEMINI_API_KEY,
    GEMINI_MODEL: cfEnv.GEMINI_MODEL ?? processEnv.GEMINI_MODEL,
    GEMINI_MODEL_LITE: cfEnv.GEMINI_MODEL_LITE ?? processEnv.GEMINI_MODEL_LITE,
    AI_FEATURES_ENABLED: cfEnv.AI_FEATURES_ENABLED ?? processEnv.AI_FEATURES_ENABLED,
  });
}

export async function getAiPublicStatus(
  overrideEnv?: Record<string, unknown>
): Promise<PublicAiStatus> {
  const config = await readServerAiConfig(overrideEnv);
  return toPublicAiStatus(config);
}

export function getTodayUtcStartIso(now: Date = new Date()): string {
  return `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
}

export async function countUserAiCallsToday(
  db: D1Database,
  userId: string,
  now: Date = new Date()
): Promise<number> {
  try {
    const startIso = getTodayUtcStartIso(now);
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS total
           FROM ai_usage_logs
          WHERE user_id = ?
            AND created_at >= ?
            AND status = 'ok'`
      )
      .bind(userId, startIso)
      .first<{ total: number }>();
    return Number(row?.total ?? 0);
  } catch {
    return 0;
  }
}

async function writeAiUsageLog(
  db: D1Database,
  entry: {
    userId: string;
    featureKey: AiFeatureKey;
    modelName: string;
    status: 'ok' | 'error' | 'quota_blocked';
    promptTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    errorMessage?: string;
    createdAt?: string;
  }
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO ai_usage_logs
           (id, user_id, feature_key, model_name, status, prompt_tokens, output_tokens, latency_ms, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        createId('aiu'),
        entry.userId,
        entry.featureKey,
        entry.modelName,
        entry.status,
        Math.max(0, Math.round(entry.promptTokens ?? 0)),
        Math.max(0, Math.round(entry.outputTokens ?? 0)),
        Math.max(0, Math.round(entry.latencyMs ?? 0)),
        (entry.errorMessage ?? '').slice(0, 260),
        entry.createdAt ?? new Date().toISOString()
      )
      .run();
  } catch {
    // Do not break user flow if audit table is unavailable on older local DBs.
  }
}

export async function generateGeminiContent(
  request: GeminiGenerateRequest,
  overrideEnv?: Record<string, unknown>
): Promise<GeminiGenerateResponse> {
  const config = await readServerAiConfig(overrideEnv);
  assertAiCallable(config);

  const selectedModel =
    request.model?.trim() ||
    (request.tier === 'lite' ? config.liteModel : config.defaultModel);

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(selectedModel)}:generateContent`;

  const generationConfig: Record<string, unknown> = {};
  if (typeof request.temperature === 'number' && Number.isFinite(request.temperature)) {
    generationConfig.temperature = request.temperature;
  }
  if (request.structuredJson) {
    generationConfig.responseMimeType = 'application/json';
  }

  const userParts: Array<Record<string, unknown>> = [{ text: request.prompt }];
  if (request.inlineMedia?.base64Data && request.inlineMedia?.mimeType) {
    userParts.push({
      inline_data: {
        mime_type: request.inlineMedia.mimeType,
        data: request.inlineMedia.base64Data,
      },
    });
  }

  const body: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: userParts,
      },
    ],
  };

  if (request.systemInstruction?.trim()) {
    body.systemInstruction = {
      parts: [{ text: request.systemInstruction.trim() }],
    };
  }

  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  const effectiveTimeoutMs =
    typeof request.timeoutMs === 'number' && Number.isFinite(request.timeoutMs) && request.timeoutMs > 0
      ? Math.round(request.timeoutMs)
      : REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), effectiveTimeoutMs);
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || err.message.includes('aborted'));
    if (isAbort) {
      throw new GeminiClientError(
        'GEMINI_TIMEOUT',
        formatFriendlyGeminiError(undefined, 'GEMINI_TIMEOUT'),
        undefined,
        `Request timed out after ${Math.round(effectiveTimeoutMs / 1000)}s`
      );
    }
    const rawDetail = sanitizeAiErrorMessage(
      err instanceof Error ? err.message : 'Falha de rede ao consultar a IA.',
      config.apiKey
    );
    throw new GeminiClientError(
      'GEMINI_HTTP_ERROR',
      formatFriendlyGeminiError(undefined, 'GEMINI_HTTP_ERROR'),
      undefined,
      rawDetail
    );
  } finally {
    clearTimeout(timeoutHandle);
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);

  if (!response.ok) {
    const rawErr = await response.text().catch(() => '');
    const technicalDetail = sanitizeAiErrorMessage(
      `HTTP ${response.status} (${selectedModel}): ${rawErr}`,
      config.apiKey
    );
    throw new GeminiClientError(
      'GEMINI_HTTP_ERROR',
      formatFriendlyGeminiError(response.status, 'GEMINI_HTTP_ERROR'),
      response.status,
      technicalDetail
    );
  }

  let payload: {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new GeminiClientError(
      'GEMINI_INVALID_RESPONSE',
      formatFriendlyGeminiError(undefined, 'GEMINI_INVALID_RESPONSE'),
      undefined,
      'Invalid JSON payload from Gemini API'
    );
  }

  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  if (!text) {
    throw new GeminiClientError(
      'GEMINI_INVALID_RESPONSE',
      'O assistente retornou uma resposta vazia. Tente novamente.',
      undefined,
      'Empty candidates text from Gemini API'
    );
  }

  return {
    text,
    model: selectedModel,
    promptTokens: Number(payload.usageMetadata?.promptTokenCount ?? 0),
    outputTokens: Number(payload.usageMetadata?.candidatesTokenCount ?? 0),
    latencyMs,
  };
}

export async function executeTrackedGeminiCall(input: {
  db: D1Database;
  user: { id: string; aiEnabled: boolean; aiDailyLimit: number };
  featureKey: AiFeatureKey;
  prompt: string;
  systemInstruction?: string;
  tier?: 'default' | 'lite';
  temperature?: number;
  structuredJson?: boolean;
  inlineMedia?: GeminiInlineMedia;
  timeoutMs?: number;
  overrideEnv?: Record<string, unknown>;
  now?: Date;
}): Promise<TrackedGeminiResult> {
  const now = input.now ?? new Date();
  const [config, policies, usedToday] = await Promise.all([
    readServerAiConfig(input.overrideEnv),
    loadSystemPolicies(input.db),
    countUserAiCallsToday(input.db, input.user.id, now),
  ]);

  const selectedModel =
    input.tier === 'lite' ? config.liteModel : config.defaultModel;

  const gate = evaluateAiGate({
    config,
    policies,
    userAiEnabled: input.user.aiEnabled,
    userDailyLimit: input.user.aiDailyLimit,
    usedToday,
  });

  if (!gate.allowed) {
    if (gate.code === 'QUOTA_EXCEEDED') {
      await writeAiUsageLog(input.db, {
        userId: input.user.id,
        featureKey: input.featureKey,
        modelName: selectedModel,
        status: 'quota_blocked',
        errorMessage: `Limite diário atingido (${usedToday}/${gate.effectiveLimit}).`,
        createdAt: now.toISOString(),
      });
    }
    throw new GeminiClientError(
      gate.code ?? 'AI_DISABLED',
      gate.userMessage ?? 'Assistente de IA indisponível no momento.',
      gate.code === 'QUOTA_EXCEEDED' ? 429 : 409
    );
  }

  const startedAt = Date.now();
  try {
    const { result } = await runGeminiWithModelFallback({
      requestedModel: selectedModel,
      fallbackModel: FALLBACK_GEMINI_MODEL,
      invoke: (modelToUse) =>
        generateGeminiContent(
          {
            prompt: input.prompt,
            systemInstruction: input.systemInstruction,
            tier: input.tier,
            model: modelToUse,
            temperature: input.temperature,
            structuredJson: input.structuredJson,
            inlineMedia: input.inlineMedia,
            timeoutMs: input.timeoutMs,
          },
          input.overrideEnv
        ),
      onFallback: async ({ fromModel, toModel, error }) => {
        const detail = sanitizeAiErrorMessage(
          error instanceof GeminiClientError
            ? error.technicalDetail ?? error.message
            : error instanceof Error
            ? error.message
            : 'Model 404 fallback',
          config.apiKey
        );
        console.warn(`[gemini] Model ${fromModel} returned 404; falling back to ${toModel}`);
        await writeAiUsageLog(input.db, {
          userId: input.user.id,
          featureKey: input.featureKey,
          modelName: fromModel,
          status: 'error',
          latencyMs: Math.max(1, Date.now() - startedAt),
          errorMessage: sanitizeAiErrorMessage(`[fallback->${toModel}] ${detail}`, config.apiKey),
          createdAt: now.toISOString(),
        });
      },
    });

    await writeAiUsageLog(input.db, {
      userId: input.user.id,
      featureKey: input.featureKey,
      modelName: result.model,
      status: 'ok',
      promptTokens: result.promptTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
      createdAt: now.toISOString(),
    });

    const nextUsed = usedToday + 1;
    return {
      ...result,
      usedToday: nextUsed,
      effectiveLimit: gate.effectiveLimit,
      remaining: Math.max(0, gate.effectiveLimit - nextUsed),
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const technicalErr = sanitizeAiErrorMessage(
      err instanceof GeminiClientError
        ? err.technicalDetail ?? err.message
        : err instanceof Error
        ? err.message
        : 'Erro desconhecido.',
      config.apiKey
    );
    await writeAiUsageLog(input.db, {
      userId: input.user.id,
      featureKey: input.featureKey,
      modelName: selectedModel,
      status: 'error',
      latencyMs,
      errorMessage: technicalErr,
      createdAt: now.toISOString(),
    });
    if (err instanceof GeminiClientError) {
      throw new GeminiClientError(
        err.code,
        err.message,
        err.status,
        technicalErr
      );
    }
    throw new GeminiClientError(
      'GEMINI_HTTP_ERROR',
      formatFriendlyGeminiError(undefined, 'GEMINI_HTTP_ERROR'),
      undefined,
      technicalErr
    );
  }
}
