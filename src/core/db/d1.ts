import { getCloudflareContext } from '@opennextjs/cloudflare';

export interface D1RunResult {
  success: boolean;
  meta: {
    changes?: number;
    duration?: number;
    last_row_id?: number;
  };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<D1RunResult>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
}

export interface WorkerEnv {
  DB?: D1Database;
  AUTH_USERS_SECRET?: string | unknown[];
  AUTH_SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_MODEL_LITE?: string;
  AI_FEATURES_ENABLED?: string;
  [key: string]: unknown;
}

export async function getWorkerEnv(): Promise<WorkerEnv> {
  try {
    const context = await getCloudflareContext({ async: true });
    if (context?.env && typeof context.env === 'object') {
      return context.env as unknown as WorkerEnv;
    }
  } catch {
    // Fallback to synchronous context lookup if async context isn't active.
  }

  try {
    const syncContext = getCloudflareContext();
    if (syncContext?.env && typeof syncContext.env === 'object') {
      return syncContext.env as unknown as WorkerEnv;
    }
  } catch {
    // Outside active Cloudflare Workers request context.
  }

  return {};
}

export async function getD1Database(): Promise<D1Database> {
  const env = await getWorkerEnv();
  if (!env.DB) {
    throw new Error('D1 binding "DB" não está disponível neste ambiente.');
  }
  return env.DB;
}
