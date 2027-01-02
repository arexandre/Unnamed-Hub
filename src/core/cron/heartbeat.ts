import { createId } from '../id';
import {
  filterSuggestionsByAvailability,
  parseGeminiStructuredJson,
} from '../ai/config';
import { buildLiveAiContext } from '../ai/contextBuilder';
import {
  executeTrackedGeminiCall,
  GeminiClientError,
} from '../ai/geminiClient';
import type { AuthUser } from '../auth/types';
import type { D1Database, WorkerEnv } from '../db/d1';
import { loadSystemPolicies } from '../db/policiesService';
import { runDueInaraRoutines } from '../inara/routines';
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
  const envAiEnabled = String(env.AI_FEATURES_ENABLED ?? 'false').trim() === 'true';
  const db: D1Database | undefined = env.DB;

  if (!db) {
    return {
      ok: true,
      triggerSource: options.triggerSource,
      aiEnabled: envAiEnabled,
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

  const policies = await loadSystemPolicies(db);
  const aiActive =
    envAiEnabled && policies.ai_master_enabled && policies.ai_heartbeat_enabled;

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

    // Advance next_run_at idempotently before invoking Gemini to avoid double runs.
    await db
      .prepare(
        `UPDATE ai_scheduled_jobs
            SET last_run_at = ?, next_run_at = ?, updated_at = ?
          WHERE id = ?`
      )
      .bind(ranAt, nextRunAt, ranAt, job.id)
      .run();

    let status = 'dormant_skipped';
    let summary = `IA pausada ou heartbeat desativado. Job "${job.name}" avançou para ${nextRunAt}.`;

    if (aiActive) {
      const userRow = await db
        .prepare(
          `SELECT id, username, display_name, role, in_household, ai_enabled, ai_daily_limit
             FROM users
            WHERE id = ?`
        )
        .bind(job.user_id)
        .first<{
          id: string;
          username: string;
          display_name: string;
          role: AuthUser['role'];
          in_household: number;
          ai_enabled: number;
          ai_daily_limit: number;
        }>();

      if (!userRow || userRow.role === 'admin' || userRow.role === 'restricted_resident') {
        status = 'skipped_role';
        summary = `Job "${job.name}" ignorado: conta não elegível para geração pessoal.`;
      } else if (userRow.ai_enabled !== 1) {
        status = 'skipped_user_disabled';
        summary = `Job "${job.name}" ignorado: IA desabilitada para o usuário.`;
      } else {
        const userObj: AuthUser = {
          id: userRow.id,
          username: userRow.username,
          displayName: userRow.display_name,
          role: userRow.role,
          inHousehold: userRow.in_household === 1,
          aiEnabled: true,
          aiDailyLimit: Number(userRow.ai_daily_limit ?? 0),
        };

        const ctx = await buildLiveAiContext(db, userObj, 'heartbeat', now);
        const blocked =
          ctx.availability.status === 'sleeping' ||
          ctx.availability.status === 'working' ||
          ctx.availability.status === 'away';

        if (blocked) {
          status = 'skipped_availability';
          summary = `Job "${job.name}" adiado: disponibilidade atual (${ctx.availability.label}).`;
        } else {
          try {
            const gen = await executeTrackedGeminiCall({
              db,
              user: userObj,
              featureKey: 'heartbeat',
              prompt: ctx.prompt,
              systemInstruction: ctx.systemInstruction,
              tier: 'lite',
              temperature: 0.35,
              structuredJson: true,
              overrideEnv: env as unknown as Record<string, unknown>,
              now,
            });
            const parsed = parseGeminiStructuredJson(gen.text);
            const { kept } = filterSuggestionsByAvailability(
              parsed.suggestions.slice(0, 2),
              ctx.availability.status
            );

            for (const s of kept) {
              await db
                .prepare(
                  `INSERT INTO ai_suggestions
                     (id, user_id, suggestion_type, title, description, payload_json, status, created_at, resolved_at)
                   VALUES (?, ?, 'mission', ?, ?, ?, 'pending', ?, NULL)`
                )
                .bind(
                  createId('sug'),
                  userObj.id,
                  s.title,
                  s.rationale,
                  JSON.stringify({
                    moduleKey: s.moduleKey,
                    rationale: s.rationale,
                    actionKind: s.actionKind,
                    actionPayload: s.actionPayload,
                    featureKey: 'heartbeat',
                    generatedByModel: gen.model,
                  }),
                  ranAt
                )
                .run();
            }
            status = 'ok';
            summary = `Job "${job.name}" executado (${gen.model}, ${kept.length} sugestão(ões), ${gen.latencyMs}ms).`;
          } catch (err) {
            if (err instanceof GeminiClientError && err.code === 'QUOTA_EXCEEDED') {
              status = 'quota_blocked';
              summary = `Job "${job.name}" pausado: cota diária atingida.`;
            } else {
              status = 'error';
              summary = `Job "${job.name}" falhou: ${
                err instanceof Error ? err.message.slice(0, 140) : 'erro desconhecido'
              }`;
            }
          }
        }
      }
    }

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

  const inaraResults = await runDueInaraRoutines(env, now).catch(() => []);
  for (const ir of inaraResults) {
    emittedLogs.push({
      jobId: null,
      userId: null,
      actionType: `inara:${ir.routineKey}`,
      status: ir.status,
      summary: ir.summary,
    });
  }

  const tickSummary = `Heartbeat (${options.cron ?? options.triggerSource}): ${jobs.length} job(s) ativo(s), ${executedCount} vencido(s), ${inaraResults.length} rotina(s) Inara. AI_ACTIVE=${aiActive}.`;
  await db
    .prepare(
      `INSERT INTO job_run_logs (id, job_id, user_id, action_type, trigger_source, status, summary, ran_at)
       VALUES (?, NULL, NULL, 'heartbeat', ?, ?, ?, ?)`
    )
    .bind(
      createId('jlog'),
      options.triggerSource,
      aiActive ? 'ok' : 'dormant_ok',
      tickSummary,
      ranAt
    )
    .run();

  return {
    ok: true,
    triggerSource: options.triggerSource,
    aiEnabled: aiActive,
    checkedJobs: jobs.length,
    executedJobs: executedCount,
    ranAt,
    logs: emittedLogs,
  };
}
