import { executeTrackedGeminiCall, type TrackedGeminiResult } from '../ai/geminiClient';
import type { D1Database } from '../db/d1';
import { insertHabitEvent } from '../db/habitEventHelper';
import type { AvencaShift } from '../sprint4/avenca';

/**
 * Adapter único entre o módulo Avenca e o núcleo do Unnamed-Hub:
 * - Ofensiva (`habit_events`) e reversão cascatada
 * - Gateway Gemini (`executeTrackedGeminiCall`)
 * - Bundle de exportação (`/api/export`)
 */

export async function emitAvencaHabitEvent(
  db: D1Database,
  input: {
    userId: string;
    shift: AvencaShift;
    businessDate: string;
    completedCount: number;
    clientEventId?: string;
    labelOverride?: string;
    actionTypeOverride?: string;
    points?: number;
    createdAt?: string;
  }
) {
  const label =
    input.labelOverride ?? (input.shift === 'manha' ? 'Avenca · Manhã' : 'Avenca · Noite');
  const actionType =
    input.actionTypeOverride ?? (input.shift === 'manha' ? 'rotina_manha' : 'rotina_noite');

  return insertHabitEvent(db, {
    userId: input.userId,
    moduleId: 'avenca',
    actionType,
    points: input.points ?? 2,
    logicalDate: input.businessDate,
    clientEventId: input.clientEventId,
    payload: {
      label,
      shift: input.shift,
      completedCount: input.completedCount,
    },
    createdAt: input.createdAt,
  });
}

export async function revertAvencaVitalityByHabitEvent(
  db: D1Database,
  userId: string,
  habitEventId: string,
  nowIso: string
): Promise<void> {
  try {
    await db
      .prepare(
        `UPDATE avenca_vitality_logs
            SET deleted_at = ?
          WHERE habit_event_id = ? AND user_id = ? AND deleted_at IS NULL`
      )
      .bind(nowIso, habitEventId, userId)
      .run();
  } catch {
    // Gracefully ignore if table is not yet present in older environments.
  }
}

export async function runAvencaGeminiCall(input: {
  db: D1Database;
  user: { id: string; aiEnabled: boolean; aiDailyLimit: number };
  prompt: string;
  systemInstruction: string;
  tier?: 'default' | 'lite';
  temperature?: number;
  structuredJson?: boolean;
}): Promise<TrackedGeminiResult> {
  return executeTrackedGeminiCall({
    db: input.db,
    user: input.user,
    featureKey: 'avenca_advisor',
    prompt: input.prompt,
    systemInstruction: input.systemInstruction,
    tier: input.tier ?? 'default',
    temperature: input.temperature ?? 0.25,
    structuredJson: input.structuredJson ?? true,
  });
}

export async function loadAvencaExportBundle(db: D1Database, userId: string) {
  const safeAll = async (sql: string) => {
    try {
      const res = await db.prepare(sql).bind(userId).all();
      return res.results ?? [];
    } catch {
      return [];
    }
  };
  const safeFirst = async (sql: string) => {
    try {
      return (await db.prepare(sql).bind(userId).first()) ?? null;
    } catch {
      return null;
    }
  };

  const [
    avencaProfile,
    avencaProducts,
    avencaProductMeta,
    avencaRoutineSteps,
    avencaLogs,
    avencaPlaylists,
    avencaPlaylistProducts,
    avencaVitalityLogs,
    avencaDailyMissions,
    avencaSosCrises,
    avencaSosLogs,
    avencaContextEntries,
    avencaMedications,
    avencaAssessments,
    avencaSharedConnections,
  ] = await Promise.all([
    safeFirst('SELECT * FROM avenca_profiles WHERE user_id = ?'),
    safeAll('SELECT * FROM avenca_products WHERE user_id = ? ORDER BY name ASC'),
    safeAll('SELECT * FROM avenca_product_meta WHERE user_id = ?'),
    safeAll('SELECT * FROM avenca_routine_steps WHERE user_id = ? ORDER BY shift ASC, step_order ASC'),
    safeAll('SELECT * FROM avenca_logs WHERE user_id = ? ORDER BY business_date DESC'),
    safeAll('SELECT * FROM avenca_playlists WHERE user_id = ? ORDER BY created_at DESC'),
    safeAll('SELECT * FROM avenca_playlist_products WHERE user_id = ? ORDER BY step_order ASC'),
    safeAll('SELECT * FROM avenca_vitality_logs WHERE user_id = ? ORDER BY logged_date DESC, created_at DESC'),
    safeAll('SELECT * FROM avenca_daily_missions WHERE user_id = ? ORDER BY mission_date DESC'),
    safeAll('SELECT * FROM avenca_sos_crises WHERE user_id = ? ORDER BY started_at DESC'),
    safeAll('SELECT * FROM avenca_sos_logs WHERE user_id = ? ORDER BY created_at DESC'),
    safeAll('SELECT * FROM avenca_context_entries WHERE user_id = ? ORDER BY created_at DESC'),
    safeAll('SELECT * FROM avenca_medications WHERE user_id = ? ORDER BY created_at DESC'),
    safeAll('SELECT * FROM avenca_assessments WHERE user_id = ? ORDER BY submitted_at DESC'),
    safeAll('SELECT * FROM avenca_shared_connections WHERE user_id = ? ORDER BY created_at DESC'),
  ]);

  return {
    avencaProfile,
    avencaProducts,
    avencaProductMeta,
    avencaRoutineSteps,
    avencaLogs,
    avencaPlaylists,
    avencaPlaylistProducts,
    avencaVitalityLogs,
    avencaDailyMissions,
    avencaSosCrises,
    avencaSosLogs,
    avencaContextEntries,
    avencaMedications,
    avencaAssessments,
    avencaSharedConnections,
  };
}
