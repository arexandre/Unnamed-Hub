import type { UserAvailabilityStatus } from '../calendar/availabilityEngine';
import type { D1Database } from '../db/d1';

export type InaraRoutineKey =
  | 'bom_dia'
  | 'boa_noite'
  | 'ociosidade'
  | 'cobranca'
  | 'despensa_alertas'
  | 'garbage_collector'
  | string;

export function shouldSendProactiveToStatus(
  routineKey: InaraRoutineKey,
  status: UserAvailabilityStatus | undefined
): boolean {
  const s = status ?? 'available';
  if (routineKey === 'bom_dia' || routineKey === 'boa_noite') {
    return s !== 'sleeping' && s !== 'away';
  }
  if (routineKey === 'garbage_collector') {
    return false;
  }
  // ociosidade, cobranca, despensa_alertas and all custom_* routines only send when available
  return s === 'available';
}

export function isRoutineDueForSchedule(input: {
  routineKey: string;
  scheduleHhmm: string | null;
  daysOfWeekJson: string;
  lastRunDate: string | null;
  lastRunAt: string | null;
  todayIso: string;
  nowHhmm: string;
  nowMs: number;
  idleTimeMin: number;
}): boolean {
  let days = [0, 1, 2, 3, 4, 5, 6];
  try {
    const parsed = JSON.parse(input.daysOfWeekJson);
    if (Array.isArray(parsed)) days = parsed;
  } catch {
    // default
  }

  const weekday = new Date(`${input.todayIso}T12:00:00.000Z`).getUTCDay();
  if (!days.includes(weekday)) return false;

  if (input.routineKey === 'ociosidade') {
    if (input.lastRunAt) {
      const lastMs = Date.parse(input.lastRunAt);
      if (Number.isFinite(lastMs) && input.nowMs - lastMs < input.idleTimeMin * 60_000) {
        return false;
      }
    }
    return true;
  }

  if (input.lastRunDate === input.todayIso) return false;
  if (!input.scheduleHhmm) return false;
  return input.nowHhmm >= input.scheduleHhmm;
}

export function verifyTelegramSecretToken(
  received: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (!received || !expected) return false;
  const enc = new TextEncoder();
  const a = enc.encode(received);
  const b = enc.encode(expected);
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function dedupeTelegramUpdate(
  db: D1Database,
  update: {
    update_id: number;
    message?: { from?: { id: number }; chat?: { id: number } };
    callback_query?: { from?: { id: number }; message?: { chat?: { id: number } } };
  }
): Promise<boolean> {
  const tgUserId =
    update.message?.from?.id ?? update.callback_query?.from?.id ?? null;
  const chatId =
    update.message?.chat?.id ?? update.callback_query?.message?.chat?.id ?? null;

  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO inara_tg_updates (update_id, telegram_user_id, chat_id, received_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind(
      update.update_id,
      tgUserId !== null ? String(tgUserId) : null,
      chatId !== null ? String(chatId) : null,
      new Date().toISOString()
    )
    .run();

  return Number(res.meta?.changes ?? 0) > 0;
}

export async function resolvePendingActionAtomic(
  db: D1Database,
  input: {
    actionId: string;
    decision: 'approved' | 'rejected';
    telegramUserId: string;
    nowIso?: string;
  }
): Promise<
  | {
      ok: true;
      action: {
        id: string;
        userId: string;
        intent: string;
        summaryText: string;
        payload: Record<string, unknown>;
      };
    }
  | { ok: false; reason: string }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const updateRes = await db
    .prepare(
      `UPDATE inara_pending_actions
          SET status = ?, resolved_at = ?
        WHERE id = ?
          AND status = 'pending'
          AND telegram_user_id = ?
          AND expires_at > ?`
    )
    .bind(input.decision, nowIso, input.actionId, input.telegramUserId, nowIso)
    .run();

  if (Number(updateRes.meta?.changes ?? 0) === 0) {
    return {
      ok: false,
      reason: 'Ação já resolvida, expirada ou pertence a outro morador.',
    };
  }

  const row = await db
    .prepare(
      `SELECT id, user_id, intent, summary_text, payload_json
         FROM inara_pending_actions
        WHERE id = ?`
    )
    .bind(input.actionId)
    .first<{
      id: string;
      user_id: string;
      intent: string;
      summary_text: string;
      payload_json: string;
    }>();

  if (!row) {
    return { ok: false, reason: 'Ação não encontrada.' };
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(row.payload_json) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  return {
    ok: true,
    action: {
      id: row.id,
      userId: row.user_id,
      intent: row.intent,
      summaryText: row.summary_text,
      payload,
    },
  };
}
