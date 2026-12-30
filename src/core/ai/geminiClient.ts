import { getCloudflareContext } from '@opennextjs/cloudflare';
import {
  assertAiCallable,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_LITE,
  GEMINI_API_BASE,
  GeminiClientError,
  resolveAiConfigFromEnv,
  toPublicAiStatus,
  type GeminiClientErrorCode,
  type PublicAiStatus,
  type ServerAiConfig,
} from './config';

export {
  assertAiCallable,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_LITE,
  GEMINI_API_BASE,
  GeminiClientError,
  resolveAiConfigFromEnv,
  toPublicAiStatus,
  type GeminiClientErrorCode,
  type PublicAiStatus,
  type ServerAiConfig,
};

export interface GeminiGenerateRequest {
  prompt: string;
  systemInstruction?: string;
  tier?: 'default' | 'lite';
  model?: string;
  temperature?: number;
}

export interface GeminiGenerateResponse {
  text: string;
  model: string;
}

/**
 * Reads server-only environment bindings from Cloudflare Workers context,
 * falling back to process.env for standard Node dev/build execution.
 */
export async function readServerAiConfig(): Promise<ServerAiConfig> {
  if (typeof window !== 'undefined') {
    throw new GeminiClientError(
      'CLIENT_RUNTIME_FORBIDDEN',
      'O cliente Gemini só pode ser executado no servidor.'
    );
  }

  let cfEnv: Record<string, unknown> = {};
  try {
    const context = await getCloudflareContext({ async: true });
    if (context?.env && typeof context.env === 'object') {
      cfEnv = context.env as unknown as Record<string, unknown>;
    }
  } catch {
    // Outside an active Cloudflare request context (e.g., local Node runtime).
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

export async function getAiPublicStatus(): Promise<PublicAiStatus> {
  const config = await readServerAiConfig();
  return toPublicAiStatus(config);
}

/**
 * Dormant server-only REST adapter for Google AI Studio (Gemini API).
 * Strictly refuses to make any outbound request unless AI_FEATURES_ENABLED === "true"
 * AND GEMINI_API_KEY is present.
 */
export async function generateGeminiContent(
  request: GeminiGenerateRequest
): Promise<GeminiGenerateResponse> {
  const config = await readServerAiConfig();
  assertAiCallable(config);

  const selectedModel =
    request.model?.trim() ||
    (request.tier === 'lite' ? config.liteModel : config.defaultModel);

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(selectedModel)}:generateContent`;

  const body: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: request.prompt }],
      },
    ],
  };

  if (request.systemInstruction?.trim()) {
    body.systemInstruction = {
      parts: [{ text: request.systemInstruction.trim() }],
    };
  }

  if (typeof request.temperature === 'number' && Number.isFinite(request.temperature)) {
    body.generationConfig = { temperature: request.temperature };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': config.apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new GeminiClientError(
      'GEMINI_HTTP_ERROR',
      `Gemini API retornou HTTP ${response.status}.`,
      response.status
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();

  if (!text) {
    throw new GeminiClientError(
      'GEMINI_INVALID_RESPONSE',
      'A resposta da Gemini API não conteve texto utilizável.'
    );
  }

  return { text, model: selectedModel };
}
