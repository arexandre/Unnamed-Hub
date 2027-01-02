import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { evaluateWellnessMissions } from '@/core/avenca/assessmentsEngine';
import { resolveSolarGuardian } from '@/core/avenca/clinicalEngine';
import {
  ensureAvencaProfile,
  loadActiveSosCrisis,
  loadRecentVitalityAndContext,
  loadStepsAndLogs,
  loadUserAssessments,
  loadUserMedications,
  loadUserPlaylists,
  loadUserProductsFull,
  syncWellnessMissionsToDb,
} from '@/core/avenca/d1Store';
import type { AvencaSolarInfo } from '@/core/avenca/types';
import { fetchWeatherForCity } from '@/core/avenca/weather';
import { buildAvencaAdherenceGrid, getLogicalWeekday } from '@/core/sprint4/avenca';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { user, db } = auth;
  const now = new Date();
  const logicalToday = getLogicalDate(now);
  const todayWeekday = getLogicalWeekday(logicalToday);

  const [
    profile,
    products,
    { steps, logs },
    playlists,
    activeSosCrisis,
    medications,
    { vitalityLogs, contextEntries },
    assessments,
  ] = await Promise.all([
    ensureAvencaProfile(db, user.id),
    loadUserProductsFull(db, user.id),
    loadStepsAndLogs(db, user.id),
    loadUserPlaylists(db, user.id),
    loadActiveSosCrisis(db, user.id),
    loadUserMedications(db, user.id),
    loadRecentVitalityAndContext(db, user.id),
    loadUserAssessments(db, user.id),
  ]);

  const weather = profile.city.trim()
    ? await fetchWeatherForCity({
        city: profile.city,
        travelMode: profile.travelMode,
        travelScenario: profile.travelScenario,
      })
    : null;
  const solarRes = resolveSolarGuardian(now, weather?.sunriseIso, weather?.sunsetIso);
  const currentShift = solarRes.shift;
  const solar: AvencaSolarInfo = {
    guardian: solarRes.guardian,
    shift: solarRes.shift,
    isDaytime: solarRes.isDaytime,
    sunriseHhmm: solarRes.sunriseHhmm,
    sunsetHhmm: solarRes.sunsetHhmm,
    nextTransitionType: solarRes.nextTransitionType,
    nextTransitionHhmm: solarRes.nextTransitionHhmm,
    nextTransitionLabel: solarRes.nextTransitionLabel,
    source: solarRes.source,
    city: weather?.city || profile.city || '',
  };

  const effectiveSpfToday = profile.spfDate === logicalToday ? profile.spfCountToday : 0;

  const todayManha =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'manha') ?? null;
  const todayNoite =
    logs.find((l) => l.businessDate === logicalToday && l.shift === 'noite') ?? null;

  // Check today's latest context metrics for sleep/water wellness missions
  const todayContext = contextEntries.find(
    (c) => c.createdAt.slice(0, 10) === logicalToday
  );
  const sleepHours =
    typeof todayContext?.metrics?.sleepHours === 'number'
      ? todayContext.metrics.sleepHours
      : null;
  const waterLiters =
    typeof todayContext?.metrics?.waterLiters === 'number'
      ? todayContext.metrics.waterLiters
      : null;

  const missionEval = evaluateWellnessMissions({
    sleepHours,
    waterLiters,
    spfCountToday: effectiveSpfToday,
    routineDoneToday: Boolean(todayManha || todayNoite),
  });
  const dailyMissions = await syncWellnessMissionsToDb(
    db,
    user.id,
    logicalToday,
    missionEval
  );

  const adherence30 = buildAvencaAdherenceGrid(
    logs.map((l) => ({ businessDate: l.businessDate, shift: l.shift })),
    logicalToday,
    30
  );

  return NextResponse.json({
    ok: true,
    logicalToday,
    currentShift,
    solar,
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
    assessments,
    dailyMissions,
  });
}
