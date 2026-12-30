export const DEFAULT_GEMINI_MODEL = 'gemini-helium';
export const DEFAULT_GEMINI_MODEL_LITE = 'gemini-3.5-flash-lite';
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface ServerAiConfig {
  apiKey: string | null;
  aiConfigured: boolean;
  aiEnabled: boolean;
  defaultModel: string;
  liteModel: string;
}

export interface PublicAiStatus {
  ok: true;
  aiConfigured: boolean;
  aiEnabled: boolean;
  defaultModel: string;
  liteModel: string;
}

export type GeminiClientErrorCode =
  | 'CLIENT_RUNTIME_FORBIDDEN'
  | 'AI_DISABLED'
  | 'AI_NOT_CONFIGURED'
  | 'GEMINI_HTTP_ERROR'
  | 'GEMINI_INVALID_RESPONSE';

export class GeminiClientError extends Error {
  readonly code: GeminiClientErrorCode;
  readonly status?: number;

  constructor(code: GeminiClientErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'GeminiClientError';
    this.code = code;
    this.status = status;
  }
}

function readStringValue(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function resolveAiConfigFromEnv(env: Record<string, unknown>): ServerAiConfig {
  const apiKey = readStringValue(env.GEMINI_API_KEY);
  const aiEnabledRaw = readStringValue(env.AI_FEATURES_ENABLED);
  const defaultModel = readStringValue(env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL;
  const liteModel = readStringValue(env.GEMINI_MODEL_LITE) ?? DEFAULT_GEMINI_MODEL_LITE;

  return {
    apiKey,
    aiConfigured: apiKey !== null,
    aiEnabled: aiEnabledRaw === 'true',
    defaultModel,
    liteModel,
  };
}

export function assertAiCallable(config: ServerAiConfig): asserts config is ServerAiConfig & {
  apiKey: string;
} {
  if (!config.aiEnabled) {
    throw new GeminiClientError(
      'AI_DISABLED',
      'As features de IA estão desativadas (AI_FEATURES_ENABLED !== "true").'
    );
  }
  if (!config.aiConfigured || !config.apiKey) {
    throw new GeminiClientError(
      'AI_NOT_CONFIGURED',
      'GEMINI_API_KEY não está configurada no ambiente do servidor.'
    );
  }
}

export function toPublicAiStatus(config: ServerAiConfig): PublicAiStatus {
  return {
    ok: true,
    aiConfigured: config.aiConfigured,
    aiEnabled: config.aiEnabled,
    defaultModel: config.defaultModel,
    liteModel: config.liteModel,
  };
}
