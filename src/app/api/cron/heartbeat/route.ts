import { NextResponse } from 'next/server';
import { requireAuth } from '@/core/auth/serverAuth';
import { runHeartbeatCron } from '@/core/cron/heartbeat';
import { getWorkerEnv } from '@/core/db/d1';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const res = await auth.db
    .prepare(
      `SELECT id, job_id, user_id, action_type, trigger_source, status, summary, ran_at
         FROM job_run_logs
        ORDER BY ran_at DESC
        LIMIT 30`
    )
    .all();

  return NextResponse.json({ ok: true, logs: res.results ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAuth(request, { adminOnly: true });
  if (!auth.ok) return auth.response;

  const env = await getWorkerEnv();
  const result = await runHeartbeatCron(
    {
      ...env,
      DB: auth.db,
      AI_FEATURES_ENABLED:
        (env.AI_FEATURES_ENABLED as string | undefined) ?? process.env.AI_FEATURES_ENABLED ?? 'false',
    },
    { triggerSource: 'manual_admin', cron: 'manual' }
  );

  return NextResponse.json(result);
}
