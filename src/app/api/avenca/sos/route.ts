import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { CRISIS_TYPES, extractClinicalTags } from '@/core/avenca/clinicalTriage';
import {
  ensureAvencaProfile,
  loadActiveSosCrisis,
  loadSosLogsPaginated,
} from '@/core/avenca/d1Store';
import { createId } from '@/core/id';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') ?? 10) || 10));

  const [activeSosCrisis, paginated] = await Promise.all([
    loadActiveSosCrisis(auth.db, auth.user.id),
    loadSosLogsPaginated(auth.db, auth.user.id, page, limit),
  ]);

  return NextResponse.json({
    ok: true,
    activeSosCrisis,
    ...paginated,
  });
}

export async function POST(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    targetZone?: unknown;
    crisisTypeId?: unknown;
    reason?: unknown;
    severity?: unknown;
    symptoms?: unknown;
    whatHappened?: unknown;
    durationLabel?: unknown;
    note?: unknown;
    activateSos?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const targetZone: 'face' | 'body' = body.targetZone === 'body' ? 'body' : 'face';
  const severity = Math.max(1, Math.min(5, Math.round(Number(body.severity ?? 3) || 3)));
  const symptoms = Array.isArray(body.symptoms)
    ? body.symptoms.filter((s): s is string => typeof s === 'string').slice(0, 12)
    : [];
  const whatHappened =
    typeof body.whatHappened === 'string' ? body.whatHappened.trim().slice(0, 260) : '';
  const durationLabel =
    typeof body.durationLabel === 'string' ? body.durationLabel.trim().slice(0, 60) : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

  const crisisDef = CRISIS_TYPES.find((c) => c.id === body.crisisTypeId);
  const reason =
    typeof body.reason === 'string' && body.reason.trim()
      ? body.reason.trim().slice(0, 160)
      : crisisDef?.label ?? 'Barreira sensibilizada';

  const profile = await ensureAvencaProfile(auth.db, auth.user.id);
  const extractedTags = extractClinicalTags({
    text: `${reason} ${whatHappened} ${note}`,
    symptoms,
    menstruates: profile.menstruates,
    hotShowerSensitivity: profile.hotShowerSensitivity,
    sensoryState: 'sos',
  });

  const clinicalPayload = {
    crisisTypeId: crisisDef?.id ?? null,
    guidance:
      crisisDef?.guidance ??
      'Suspenda ativos Nível 3 e foque em reparo lipídico com Ceramidas e Pantenol.',
    extractedTags,
    severity,
    targetZone,
  };

  const nowIso = new Date().toISOString();
  const shouldActivate = body.activateSos !== false;
  let crisis = await loadActiveSosCrisis(auth.db, auth.user.id);
  const logId = createId('avsl');

  if (shouldActivate) {
    if (!crisis) {
      const crisisId = createId('avsc');
      const dayTotal = crisisDef?.defaultDayTotal ?? 5;
      await auth.db
        .prepare(
          `INSERT INTO avenca_sos_crises
             (id, user_id, is_active, target_zone, reason, day_current, day_total, crisis_start_log_id, clinical_payload_json, started_at, resolved_at)
           VALUES (?, ?, 1, ?, ?, 1, ?, ?, ?, ?, NULL)`
        )
        .bind(
          crisisId,
          auth.user.id,
          targetZone,
          reason,
          dayTotal,
          logId,
          JSON.stringify(clinicalPayload),
          nowIso
        )
        .run();
      crisis = await loadActiveSosCrisis(auth.db, auth.user.id);
    } else {
      await auth.db
        .prepare(
          `UPDATE avenca_sos_crises
              SET target_zone = ?, reason = ?, clinical_payload_json = ?
            WHERE id = ? AND user_id = ?`
        )
        .bind(targetZone, reason, JSON.stringify(clinicalPayload), crisis.id, auth.user.id)
        .run();
      crisis = await loadActiveSosCrisis(auth.db, auth.user.id);
    }
  }

  await auth.db
    .prepare(
      `INSERT INTO avenca_sos_logs
         (id, crisis_id, user_id, target_zone, severity, symptoms_json, what_happened, duration_label, note, clinical_payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      logId,
      crisis?.id ?? null,
      auth.user.id,
      targetZone,
      severity,
      JSON.stringify(symptoms),
      whatHappened,
      durationLabel,
      note,
      JSON.stringify(clinicalPayload),
      nowIso
    )
    .run();

  return NextResponse.json(
    { ok: true, logId, activeSosCrisis: crisis, clinicalPayload },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: { action?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const crisis = await loadActiveSosCrisis(auth.db, auth.user.id);
  if (!crisis) {
    return NextResponse.json({ ok: true, activeSosCrisis: null });
  }

  const nowIso = new Date().toISOString();

  if (body.action === 'resolve') {
    await auth.db
      .prepare(
        `UPDATE avenca_sos_crises
            SET is_active = 0, resolved_at = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(nowIso, crisis.id, auth.user.id)
      .run();
    return NextResponse.json({ ok: true, activeSosCrisis: null });
  }

  if (body.action === 'advance_day') {
    const nextDay = Math.min(crisis.dayTotal, crisis.dayCurrent + 1);
    await auth.db
      .prepare(
        `UPDATE avenca_sos_crises
            SET day_current = ?
          WHERE id = ? AND user_id = ?`
      )
      .bind(nextDay, crisis.id, auth.user.id)
      .run();
    return NextResponse.json({
      ok: true,
      activeSosCrisis: { ...crisis, dayCurrent: nextDay },
    });
  }

  return NextResponse.json({ ok: true, activeSosCrisis: crisis });
}
