import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { getSaoPauloTodayDate } from '@/core/avenca/clinicalTriage';
import {
  loadRecentVitalityAndContext,
  loadStepsAndLogs,
  loadUserProductsFull,
} from '@/core/avenca/d1Store';
import { computeAvencaStats, type AvencaStatsPeriod } from '@/core/avenca/statsEngine';

export const dynamic = 'force-dynamic';

const VALID_PERIODS = new Set<AvencaStatsPeriod>(['week', 'month', 'year', 'all']);

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const rawPeriod = url.searchParams.get('period') ?? 'month';
  const period: AvencaStatsPeriod = VALID_PERIODS.has(rawPeriod as AvencaStatsPeriod)
    ? (rawPeriod as AvencaStatsPeriod)
    : 'month';

  const [{ vitalityLogs }, { logs }, products] = await Promise.all([
    loadRecentVitalityAndContext(auth.db, auth.user.id, 500),
    loadStepsAndLogs(auth.db, auth.user.id),
    loadUserProductsFull(auth.db, auth.user.id),
  ]);

  const todaySp = getSaoPauloTodayDate();
  const stats = computeAvencaStats(vitalityLogs, logs, products, period, todaySp);

  return NextResponse.json({ ok: true, stats });
}
