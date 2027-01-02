import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import {
  ensureAvencaProfile,
  loadActiveSosCrisis,
  loadRecentVitalityAndContext,
  loadStepsAndLogs,
  loadUserMedications,
  loadUserPlaylists,
  loadUserProductsFull,
} from '@/core/avenca/d1Store';
import { getGuardianPersona } from '@/core/avenca/clinicalEngine';
import { buildAvencaAdherenceGrid, getLogicalWeekday } from '@/core/sprint4/avenca';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const now = new Date();
  const logicalToday = getLogicalDate(now);
  const persona = getGuardianPersona(now);
  const currentShift = persona.shift;
  const todayWeekday = getLogicalWeekday(logicalToday);

  const [
    profile,
    products,
    { steps, logs },
    playlists,
    activeSosCrisis,
    medications,
    { vitalityLogs, contextEntries },
  ] = await Promise.all([
    ensureAvencaProfile(db, user.id),
    loadUserProductsFull(db, user.id),
    loadStepsAndLogs(db, user.id),
    loadUserPlaylists(db, user.id),
    loadActiveSosCrisis(db, user.id),
    loadUserMedications(db, user.id),
    loadRecentVitalityAndContext(db, user.id),
  ]);

  // Reset spfCountToday visually when spfDate !== logicalToday
  const effectiveSpfToday = profile.spfDate === logicalToday ? profile.spfCountToday : 0;

  const todayManha =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'manha') ?? null;
  const todayNoite =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'noite') ?? null;

  const adherence30 = buildAvencaAdherenceGrid(
    logs.map((l) => ({ businessDate: l.businessDate, shift: l.shift })),
    logicalToday,
    30
  );

  return NextResponse.json({
    ok: true,
    logicalToday,
    currentShift,
    todayWeekday,
    profile: {
      ...profile,
      spfCountToday: effectiveSpfToday,
    },
    products,
    steps,
    logs,
    todayLogs: {
      manha: todayManha,
      noite: todayNoite,
    },
    adherence30,
    playlists,
    activeSosCrisis,
    medications,
    vitalityLogs,
    contextEntries,
  });
}
