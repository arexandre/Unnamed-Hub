import { createId } from '../id';
import type { D1Database } from '../db/d1';

export type InaraBotLogLevel = 'info' | 'warning' | 'error' | 'critical';
export type InaraBotLogCategory =
  | 'auth'
  | 'ia'
  | 'parsing'
  | 'telegram_api'
  | 'db'
  | 'routine'
  | 'media';

export async function writeInaraBotLog(
  db: D1Database | undefined,
  entry: {
    level: InaraBotLogLevel;
    category: InaraBotLogCategory;
    message: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO inara_bot_logs (id, level, category, message, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(
        createId('ibl'),
        entry.level,
        entry.category,
        entry.message.slice(0, 500),
        JSON.stringify(entry.details ?? {}).slice(0, 4000),
        new Date().toISOString()
      )
      .run();
  } catch {
    // Never throw from logger.
  }
}
