export type JobActionType =
  | 'nightly_digest'
  | 'weekly_review'
  | 'auto_achievements_check'
  | 'email_digest';

export interface ScheduledJobRow {
  id: string;
  user_id: string;
  name: string;
  action_type: JobActionType;
  schedule_hhmm: string;
  days_of_week_json: string;
  enabled: number;
  trigger_on_all_completed: number;
  last_run_at: string | null;
  next_run_at: string | null;
}

/**
 * Computes the next UTC ISO execution timestamp for a job scheduled at
 * `scheduleHhmm` in America/Sao_Paulo (UTC-3 year-round, no DST) on any day
 * listed in `daysOfWeek` (0 = Sunday .. 6 = Saturday).
 */
export function computeNextRunAt(
  scheduleHhmm: string,
  daysOfWeek: number[],
  now: Date = new Date()
): string {
  const [hStr, mStr] = scheduleHhmm.split(':');
  const targetHourSp = Math.max(0, Math.min(23, Number(hStr) || 0));
  const targetMinSp = Math.max(0, Math.min(59, Number(mStr) || 0));
  const validDays =
    Array.isArray(daysOfWeek) && daysOfWeek.length > 0
      ? new Set(daysOfWeek.map((d) => ((Number(d) % 7) + 7) % 7))
      : new Set([0, 1, 2, 3, 4, 5, 6]);

  // America/Sao_Paulo is UTC-3 (no DST since 2019).
  const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
  const nowSpMs = now.getTime() - SP_OFFSET_MS;
  const nowSp = new Date(nowSpMs);

  const baseYear = nowSp.getUTCFullYear();
  const baseMonth = nowSp.getUTCMonth();
  const baseDate = nowSp.getUTCDate();

  for (let dayOffset = 0; dayOffset <= 8; dayOffset += 1) {
    const candidateSp = new Date(
      Date.UTC(baseYear, baseMonth, baseDate + dayOffset, targetHourSp, targetMinSp, 0, 0)
    );
    const weekday = candidateSp.getUTCDay();
    if (!validDays.has(weekday)) continue;
    const candidateUtcMs = candidateSp.getTime() + SP_OFFSET_MS;
    if (candidateUtcMs > now.getTime()) {
      return new Date(candidateUtcMs).toISOString();
    }
  }

  return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
}
