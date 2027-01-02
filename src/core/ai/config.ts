import type { HubModuleKey } from '../modules/registry';
import type { UserAvailabilityStatus } from '../calendar/availabilityEngine';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GEMINI_MODEL_LITE = 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export type AiFeatureKey =
  | 'daily_briefing'
  | 'weekly_review'
  | 'custom_check'
  | 'heartbeat'
  | 'avenca_advisor'
  | 'inara_telegram'
  | 'inara_journal';

export const DEFAULT_INARA_SUGGESTION_TASK_STATUS = 'todo' as const;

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
  aiMasterEnabled?: boolean;
  aiHeartbeatEnabled?: boolean;
  dailyLimitPerUser?: number;
  defaultModel: string;
  liteModel: string;
  geminiKeyConfigured?: boolean;
  enabledFlag?: boolean;
}

export type GeminiClientErrorCode =
  | 'CLIENT_RUNTIME_FORBIDDEN'
  | 'AI_DISABLED'
  | 'AI_MASTER_PAUSED'
  | 'AI_NOT_CONFIGURED'
  | 'USER_AI_DISABLED'
  | 'QUOTA_EXCEEDED'
  | 'GEMINI_HTTP_ERROR'
  | 'GEMINI_TIMEOUT'
  | 'GEMINI_INVALID_RESPONSE';

export class GeminiClientError extends Error {
  readonly code: GeminiClientErrorCode;
  readonly status?: number;
  readonly technicalDetail?: string;

  constructor(
    code: GeminiClientErrorCode,
    message: string,
    status?: number,
    technicalDetail?: string
  ) {
    super(message);
    this.name = 'GeminiClientError';
    this.code = code;
    this.status = status;
    this.technicalDetail = technicalDetail;
  }
}

export function isGeminiModelNotFoundError(status?: number, detail?: string): boolean {
  if (status === 404) return true;
  if (!detail) return false;
  const lower = detail.toLowerCase();
  return (
    lower.includes('not_found') ||
    lower.includes('no longer available') ||
    lower.includes('not found for api version')
  );
}

export function formatFriendlyGeminiError(status?: number, code?: GeminiClientErrorCode): string {
  if (code === 'GEMINI_TIMEOUT') {
    return 'O assistente demorou mais do que o esperado para responder. Tente novamente.';
  }
  if (code === 'GEMINI_INVALID_RESPONSE') {
    return 'O assistente retornou uma resposta inesperada. Tente novamente.';
  }
  if (status === 404) {
    return 'O modelo de IA configurado está indisponível no momento. Tente novamente em instantes.';
  }
  if (status === 429) {
    return 'O assistente recebeu muitas solicitações agora. Aguarde alguns instantes e tente novamente.';
  }
  if (status === 401 || status === 403) {
    return 'A integração com o assistente precisa ser verificada pelo administrador.';
  }
  return 'Não foi possível falar com o assistente de IA agora. Tente novamente em instantes.';
}

export async function runGeminiWithModelFallback<T>(input: {
  requestedModel: string;
  fallbackModel?: string;
  invoke: (model: string) => Promise<T>;
  onFallback?: (info: { fromModel: string; toModel: string; error: unknown }) => Promise<void> | void;
}): Promise<{ result: T; usedModel: string; fellBack: boolean }> {
  const fallbackModel = input.fallbackModel ?? FALLBACK_GEMINI_MODEL;
  try {
    const result = await input.invoke(input.requestedModel);
    return { result, usedModel: input.requestedModel, fellBack: false };
  } catch (err) {
    const shouldFallback =
      err instanceof GeminiClientError &&
      isGeminiModelNotFoundError(err.status, err.technicalDetail ?? err.message) &&
      input.requestedModel !== fallbackModel;
    if (!shouldFallback) {
      throw err;
    }
    await input.onFallback?.({
      fromModel: input.requestedModel,
      toModel: fallbackModel,
      error: err,
    });
    const result = await input.invoke(fallbackModel);
    return { result, usedModel: fallbackModel, fellBack: true };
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
  const aiEnabled =
    env.AI_FEATURES_ENABLED === true ||
    aiEnabledRaw?.toLowerCase() === 'true' ||
    aiEnabledRaw === '1';
  const defaultModel = readStringValue(env.GEMINI_MODEL) ?? DEFAULT_GEMINI_MODEL;
  const liteModel = readStringValue(env.GEMINI_MODEL_LITE) ?? DEFAULT_GEMINI_MODEL_LITE;

  return {
    apiKey,
    aiConfigured: apiKey !== null,
    aiEnabled,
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
      'O assistente de IA está temporariamente desativado.'
    );
  }
  if (!config.aiConfigured || !config.apiKey) {
    throw new GeminiClientError(
      'AI_NOT_CONFIGURED',
      'O assistente de IA ainda não está pronto neste ambiente.'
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

export interface AiGateResult {
  allowed: boolean;
  effectiveLimit: number;
  remaining: number;
  code?: 'AI_MASTER_PAUSED' | 'AI_DISABLED' | 'AI_NOT_CONFIGURED' | 'USER_AI_DISABLED' | 'QUOTA_EXCEEDED';
  userMessage?: string;
}

export function evaluateAiGate(input: {
  config: ServerAiConfig;
  policies: { ai_master_enabled: boolean; ai_daily_limit_per_user: number };
  userAiEnabled: boolean;
  userDailyLimit: number;
  usedToday: number;
}): AiGateResult {
  const globalLimit = Math.max(1, Math.round(input.policies.ai_daily_limit_per_user || 12));
  const effectiveLimit =
    input.userDailyLimit > 0 ? Math.min(input.userDailyLimit, globalLimit) : globalLimit;
  const used = Math.max(0, Math.round(input.usedToday || 0));
  const remaining = Math.max(0, effectiveLimit - used);

  if (!input.policies.ai_master_enabled) {
    return {
      allowed: false,
      effectiveLimit,
      remaining,
      code: 'AI_MASTER_PAUSED',
      userMessage: 'O assistente está pausado pelo administrador no momento.',
    };
  }
  if (!input.config.aiEnabled) {
    return {
      allowed: false,
      effectiveLimit,
      remaining,
      code: 'AI_DISABLED',
      userMessage: 'O assistente inteligente está temporariamente indisponível.',
    };
  }
  if (!input.config.aiConfigured || !input.config.apiKey) {
    return {
      allowed: false,
      effectiveLimit,
      remaining,
      code: 'AI_NOT_CONFIGURED',
      userMessage: 'O assistente inteligente ainda está sendo preparado neste ambiente.',
    };
  }
  if (!input.userAiEnabled) {
    return {
      allowed: false,
      effectiveLimit,
      remaining,
      code: 'USER_AI_DISABLED',
      userMessage: 'O acesso à Central da IA não está habilitado para esta conta.',
    };
  }
  if (used >= effectiveLimit) {
    return {
      allowed: false,
      effectiveLimit,
      remaining: 0,
      code: 'QUOTA_EXCEEDED',
      userMessage: `Você atingiu o limite diário de ${effectiveLimit} gerações de IA. Tente novamente amanhã.`,
    };
  }

  return {
    allowed: true,
    effectiveLimit,
    remaining,
  };
}

export type SuggestedActionKind =
  | 'none'
  | 'create_inara_task'
  | 'create_calendar_event'
  | 'mark_done';

export interface ParsedAiSuggestion {
  title: string;
  moduleKey: HubModuleKey | 'geral';
  rationale: string;
  actionKind: SuggestedActionKind;
  actionPayload: {
    title?: string;
    dueDate?: string;
    eventDate?: string;
    startTime?: string;
    area?: string;
    category?: string;
  };
}

export interface ParsedGeminiStructuredResponse {
  headline: string;
  summary: string;
  suggestions: ParsedAiSuggestion[];
}

const VALID_MODULE_KEYS = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'financas',
  'layers',
  'metas',
  'calendario',
  'geral',
]);

const VALID_ACTION_KINDS = new Set<SuggestedActionKind>([
  'none',
  'create_inara_task',
  'create_calendar_event',
  'mark_done',
]);

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseGeminiStructuredJson(rawText: string): ParsedGeminiStructuredResponse {
  const cleaned = stripJsonFences(rawText);
  let parsed: Record<string, unknown> | null = null;
  try {
    const candidate = JSON.parse(cleaned);
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      parsed = candidate as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }

  if (!parsed) {
    const fallbackSummary = rawText.replace(/\s+/g, ' ').trim().slice(0, 360);
    return {
      headline: 'Resumo gerado',
      summary: fallbackSummary || 'Não foi possível estruturar os detalhes desta resposta.',
      suggestions: [],
    };
  }

  const headline =
    typeof parsed.headline === 'string' && parsed.headline.trim()
      ? parsed.headline.trim().slice(0, 120)
      : 'Briefing do Hub';
  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 600)
      : '';

  const rawList = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
  const suggestions: ParsedAiSuggestion[] = [];

  for (const item of rawList.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
    if (!title) continue;
    const moduleRaw = typeof obj.moduleKey === 'string' ? obj.moduleKey.trim().toLowerCase() : 'geral';
    const moduleKey = (VALID_MODULE_KEYS.has(moduleRaw) ? moduleRaw : 'geral') as HubModuleKey | 'geral';
    const rationale =
      typeof obj.rationale === 'string'
        ? obj.rationale.trim().slice(0, 260)
        : typeof obj.description === 'string'
        ? obj.description.trim().slice(0, 260)
        : '';
    const actionRaw =
      typeof obj.actionKind === 'string' ? obj.actionKind.trim() : 'mark_done';
    const actionKind: SuggestedActionKind = VALID_ACTION_KINDS.has(actionRaw as SuggestedActionKind)
      ? (actionRaw as SuggestedActionKind)
      : 'mark_done';
    const payloadRaw =
      obj.actionPayload && typeof obj.actionPayload === 'object' && !Array.isArray(obj.actionPayload)
        ? (obj.actionPayload as Record<string, unknown>)
        : {};

    suggestions.push({
      title,
      moduleKey,
      rationale,
      actionKind,
      actionPayload: {
        title: typeof payloadRaw.title === 'string' ? payloadRaw.title.trim().slice(0, 140) : title,
        dueDate:
          typeof payloadRaw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payloadRaw.dueDate)
            ? payloadRaw.dueDate
            : undefined,
        eventDate:
          typeof payloadRaw.eventDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payloadRaw.eventDate)
            ? payloadRaw.eventDate
            : undefined,
        startTime:
          typeof payloadRaw.startTime === 'string' && /^\d{2}:\d{2}$/.test(payloadRaw.startTime)
            ? payloadRaw.startTime
            : undefined,
        area: typeof payloadRaw.area === 'string' ? payloadRaw.area.trim().slice(0, 40) : undefined,
        category:
          typeof payloadRaw.category === 'string' ? payloadRaw.category.trim().slice(0, 40) : undefined,
      },
    });
  }

  return { headline, summary, suggestions };
}

const BLOCKED_HABIT_MODULES = new Set<string>([
  'inara',
  'academia',
  'companero',
  'avenca',
  'leitura',
]);

export function filterSuggestionsByAvailability(
  suggestions: readonly ParsedAiSuggestion[],
  availabilityStatus: UserAvailabilityStatus | null | undefined
): {
  kept: ParsedAiSuggestion[];
  blockedCount: number;
} {
  const isBlockedWindow =
    availabilityStatus === 'sleeping' ||
    availabilityStatus === 'working' ||
    availabilityStatus === 'away';

  if (!isBlockedWindow) {
    return { kept: [...suggestions], blockedCount: 0 };
  }

  const kept: ParsedAiSuggestion[] = [];
  let blockedCount = 0;

  for (const s of suggestions) {
    const targetsBlockedModule =
      BLOCKED_HABIT_MODULES.has(s.moduleKey) || s.actionKind === 'create_inara_task';
    if (targetsBlockedModule) {
      blockedCount += 1;
      continue;
    }
    kept.push(s);
  }

  return { kept, blockedCount };
}

export function sanitizeAiErrorMessage(message: string, secretToRedact?: string | null): string {
  let clean = String(message || 'Erro ao comunicar com o assistente de IA.');
  if (secretToRedact && secretToRedact.length >= 6) {
    clean = clean.split(secretToRedact).join('[REDACTED]');
  }
  clean = clean.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]');
  return clean.slice(0, 260);
}
