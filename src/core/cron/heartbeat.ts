import { createId } from '../id';
import type { D1Database, WorkerEnv } from '../db/d1';
import { computeNextRunAt, type ScheduledJobRow } from './schedule';

export interface HeartbeatSummary {
  ok: true;
  triggerSource: string;
  aiEnabled: boolean;
  checkedJobs: number;
  executedJobs: number;
  ranAt: string;
  logs: Array<{
    jobId: string | null;
    userId: string | null;
    actionType: string;
    status: string;
    summary: string;
  }>;
}

function parseDaysJson(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v) => typeof v === 'number' && v >= 0 && v <= 6);
    }
  } catch {
    // Fallback to every day.
  }
  return [0, 1, 2, 3, 4, 5, 6];
}

export async function runHeartbeatCron(
  env: WorkerEnv,
  options: { triggerSource: 'scheduled' | 'manual_admin'; cron?: string; now?: Date }
): Promise<HeartbeatSummary> {
  const now = options.now ?? new Date();
  const ranAt = now.toISOString();
  const aiEnabled = String(env.AI_FEATURES_ENABLED ?? 'false').trim() === 'true';
  const db: D1Database | undefined = env.DB;

  if (!db) {
    return {
      ok: true,
      triggerSource: options.triggerSource,
      aiEnabled,
      checkedJobs: 0,
      executedJobs: 0,
      ranAt,
      logs: [
        {
          jobId: null,
          userId: null,
          actionType: 'heartbeat',
          status: 'skipped_no_db',
          summary: 'Binding D1 DB ausente neste ambiente.',
        },
      ],
    };
  }

  const allEnabled = await db
    .prepare(
      `SELECT id, user_id, name, action_type, schedule_hhmm, days_of_week_json,
              enabled, trigger_on_all_completed, last_run_at, next_run_at
         FROM ai_scheduled_jobs
        WHERE enabled = 1`
    )
    .all<ScheduledJobRow>();

  const jobs = allEnabled.results ?? [];
  const emittedLogs: HeartbeatSummary['logs'] = [];
  let executedCount = 0;

  for (const job of jobs) {
    const isDue = !job.next_run_at || job.next_run_at <= ranAt;
    if (!isDue) continue;

    executedCount += 1;
    const days = parseDaysJson(job.days_of_week_json);
    const nextRunAt = computeNextRunAt(job.schedule_hhmm, days, now);

    // Strictly respect AI_FEATURES_ENABLED=false in Sprint 1 (never call Gemini).
    const status = aiEnabled ? 'queued_ready' : 'dormant_skipped';
    const summary = aiEnabled
      ? `Job "${job.name}" avaliado e marcado para execução.`
      : `IA dormente (AI_FEATURES_ENABLED=false). Job "${job.name}" avançou para ${nextRunAt} sem chamar Gemini.`;

    await db
      .prepare(
        `UPDATE ai_scheduled_jobs
            SET last_run_at = ?, next_run_at = ?, updated_at = ?
          WHERE id = ?`
      )
      .bind(ranAt, nextRunAt, ranAt, job.id)
      .run();

    await db
      .prepare(
        `INSERT INTO job_run_logs (id, job_id, user_id, action_type, trigger_source, status, summary, ran_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        createId('jlog'),
        job.id,
        job.user_id,
        job.action_type,
        options.triggerSource,
        status,
        summary,
        ranAt
      )
      .run();

    emittedLogs.push({
      jobId: job.id,
      userId: job.user_id,
      actionType: job.action_type,
      status,
      summary,
    });
  }

  // Always write a lightweight heartbeat tick log when invoked.
  const tickSummary = `Heartbeat (${options.cron ?? options.triggerSource}): ${jobs.length} job(s) ativo(s), ${executedCount} vencido(s). AI_FEATURES_ENABLED=${aiEnabled}.`;
  await db
    .prepare(
      `INSERT INTO job_run_logs (id, job_id, user_id, action_type, trigger_source, status, summary, ran_at)
       VALUES (?, NULL, NULL, 'heartbeat', ?, ?, ?, ?)`
    )
    .bind(
      createId('jlog'),
      options.triggerSource,
      aiEnabled ? 'ok' : 'dormant_ok',
      tickSummary,
      ranAt
    )
    .run();

  return {
    ok: true,
    triggerSource: options.triggerSource,
    aiEnabled,
    checkedJobs: jobs.length,
    executedJobs: executedCount,
    ranAt,
    logs: emittedLogs,
  };
}
