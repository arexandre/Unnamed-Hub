import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { evaluateWellnessMissions } from '@/core/avenca/assessmentsEngine';
import { extractClinicalTags } from '@/core/avenca/clinicalTriage';
import {
  ensureAvencaProfile,
  loadRecentVitalityAndContext,
  loadStepsAndLogs,
  syncWellnessMissionsToDb,
} from '@/core/avenca/d1Store';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const { contextEntries } = await loadRecentVitalityAndContext(auth.db, auth.user.id);
  return NextResponse.json({ ok: true, contextEntries });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    rawText?: unknown;
    stressLevel?: unknown;
    sleepHours?: unknown;
    waterLiters?: unknown;
    triggers?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const logicalToday = getLogicalDate(now);
  const profile = await ensureAvencaProfile(auth.db, auth.user.id);

  const rawText = typeof body.rawText === 'string' ? body.rawText.trim().slice(0, 500) : '';
  const stressLevel = Math.max(1, Math.min(5, Math.round(Number(body.stressLevel ?? 3) || 3)));
  const sleepHours =
    body.sleepHours !== undefined && body.sleepHours !== null && body.sleepHours !== ''
      ? Math.max(0, Math.min(24, Number(body.sleepHours) || 0))
      : null;
  const waterLiters =
    body.waterLiters !== undefined && body.waterLiters !== null && body.waterLiters !== ''
      ? Math.max(0, Math.min(12, Number(body.waterLiters) || 0))
      : null;
  const triggers = Array.isArray(body.triggers)
    ? body.triggers.filter((t): t is string => typeof t === 'string').slice(0, 10)
    : [];

  const extractedTags = extractClinicalTags({
    text: `${rawText} ${sleepHours !== null && sleepHours < 6 ? 'noite mal dormida sono' : ''}`,
    triggers,
    menstruates: profile.menstruates,
    hotShowerSensitivity: profile.hotShowerSensitivity,
  });

  const insightParts: string[] = [];
  if (stressLevel >= 4) {
    insightParts.push('Estresse elevado aumenta citocinas inflamatórias; evite empilhar ácidos.');
  }
  if (sleepHours !== null && sleepHours < 6) {
    insightParts.push('Sono curto reduz o reparo lipídico noturno.');
  } else if (sleepHours !== null && sleepHours >= 7) {
    insightParts.push('Sono reparador (>= 7h) registrado.');
  }
  if (waterLiters !== null && waterLiters >= 2) {
    insightParts.push('Meta hídrica (>= 2L) alcançada.');
  }
  const biologicalInsight =
    insightParts.join(' ') || 'Contexto diário registrado para correlação com sua barreira.';

  const metrics: Record<string, unknown> = {};
  if (sleepHours !== null) metrics.sleepHours = sleepHours;
  if (waterLiters !== null) metrics.waterLiters = waterLiters;

  const id = createId('avctx');
  await auth.db
    .prepare(
      `INSERT INTO avenca_context_entries
         (id, user_id, raw_text, stress_level, extracted_tags_json, biological_insight, metrics_json, pulse_payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?)`
    )
    .bind(
      id,
      auth.user.id,
      rawText || `Registro de contexto (estresse ${stressLevel}/5)`,
      stressLevel,
      JSON.stringify(extractedTags),
      biologicalInsight,
      JSON.stringify(metrics),
      nowIso
    )
    .run();

  const { logs } = await loadStepsAndLogs(auth.db, auth.user.id);
  const routineDoneToday = logs.some((l) => l.businessDate === logicalToday);
  const effectiveSpfToday = profile.spfDate === logicalToday ? profile.spfCountToday : 0;

  const missions = evaluateWellnessMissions({
    sleepHours,
    waterLiters,
    spfCountToday: effectiveSpfToday,
    routineDoneToday,
  });
  const dailyMissions = await syncWellnessMissionsToDb(
    auth.db,
    auth.user.id,
    logicalToday,
    missions
  );

  return NextResponse.json(
    {
      ok: true,
      entry: {
        id,
        userId: auth.user.id,
        rawText: rawText || `Registro de contexto (estresse ${stressLevel}/5)`,
        stressLevel,
        extractedTags,
        biologicalInsight,
        metrics,
        pulsePayload: {},
        createdAt: nowIso,
      },
      dailyMissions,
    },
    { status: 201 }
  );
}
