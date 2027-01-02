import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { SPF_MAX_DAILY, VITALITY_POINTS } from '@/core/avenca/clinicalEngine';
import { ensureAvencaProfile, recordVitalityLog } from '@/core/avenca/d1Store';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';
import type { FaceZonesMap, SkinType } from '@/core/avenca/types';

export const dynamic = 'force-dynamic';

const VALID_SKIN_TYPES = new Set<SkinType>(['mista', 'oleosa', 'seca', 'sensivel', 'normal']);

export async function PATCH(request: Request) {
  const auth = await requirePersonalAuth(request, { moduleKey: 'avenca' });
  if (!auth.ok) return auth.response;

  let body: {
    action?: unknown;
    activePlaylistId?: unknown;
    todayCustomProductIds?: unknown;
    shavedToday?: unknown;
    faceZones?: unknown;
    activePlayerStep?: unknown;
    barrierResting?: unknown;
    skinType?: unknown;
    sensoryState?: unknown;
    triggers?: unknown;
    pulseNote?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const { db, user } = auth;
  const now = new Date();
  const nowIso = now.toISOString();
  const logicalToday = getLogicalDate(now);
  const profile = await ensureAvencaProfile(db, user.id);

  // Action 1: SPF Boost (+15 pts, max 3/day)
  if (body.action === 'spf_boost') {
    const currentSpf = profile.spfDate === logicalToday ? profile.spfCountToday : 0;
    if (currentSpf >= SPF_MAX_DAILY) {
      return NextResponse.json({
        ok: true,
        spfCountToday: currentSpf,
        limitReached: true,
        plantPoints: profile.plantPoints,
      });
    }
    const nextSpf = currentSpf + 1;
    const nextPoints = profile.plantPoints + VITALITY_POINTS.spf_boost;
    await db
      .prepare(
        `UPDATE avenca_profiles
            SET spf_count_today = ?, spf_date = ?, plant_points = ?, thirsty = 0, updated_at = ?
          WHERE user_id = ?`
      )
      .bind(nextSpf, logicalToday, nextPoints, nowIso, user.id)
      .run();

    await recordVitalityLog(db, {
      userId: user.id,
      actionType: 'spf_boost',
      points: VITALITY_POINTS.spf_boost,
      loggedDate: logicalToday,
      createdAt: nowIso,
    });

    return NextResponse.json({
      ok: true,
      spfCountToday: nextSpf,
      limitReached: false,
      pointsAwarded: VITALITY_POINTS.spf_boost,
      plantPoints: nextPoints,
    });
  }

  // Action 2: Quick Pulse of the Day (+10 pts 1x/day + context entry)
  if (body.action === 'pulse') {
    const validSensory = new Set(['equilibrada', 'sede_extrema', 'pico_oleo', 'sos']);
    const sensoryState =
      typeof body.sensoryState === 'string' && validSensory.has(body.sensoryState)
        ? body.sensoryState
        : 'equilibrada';
    const triggers = Array.isArray(body.triggers)
      ? body.triggers.filter((t): t is string => typeof t === 'string').slice(0, 10)
      : [];
    const pulseNote = typeof body.pulseNote === 'string' ? body.pulseNote.trim().slice(0, 320) : '';

    const alreadyPulsedToday = profile.lastQuickCheckin?.loggedDate === logicalToday;
    const pointsAwarded = alreadyPulsedToday ? 0 : VITALITY_POINTS.daily_pulse;
    const nextPoints = profile.plantPoints + pointsAwarded;

    const pulseSnapshot = {
      sensoryState,
      triggers,
      loggedDate: logicalToday,
      updatedAt: nowIso,
    };

    const rawText =
      pulseNote ||
      `Pulso do Dia (${sensoryState})${triggers.length ? `: ${triggers.join(', ')}` : ''}`;

    const insight =
      sensoryState === 'sos'
        ? 'Sinal de alerta sensorial: reduza esfoliantes e reforce Pantenol/Ceramidas.'
        : sensoryState === 'sede_extrema'
        ? 'Desidratação superficial detectada: combine umectante com selagem lipídica após o banho.'
        : sensoryState === 'pico_oleo'
        ? 'Excesso sebáceo na Zona T: evite lavar com água quente ou sabonetes adstringentes.'
        : 'Barreira estável hoje: mantenha o ritmo do turno sem adicionar novos ativos.';

    await db
      .prepare(
        `UPDATE avenca_profiles
            SET last_quick_checkin_json = ?, plant_points = ?, thirsty = 0, updated_at = ?
          WHERE user_id = ?`
      )
      .bind(JSON.stringify(pulseSnapshot), nextPoints, nowIso, user.id)
      .run();

    await db
      .prepare(
        `INSERT INTO avenca_context_entries
           (id, user_id, raw_text, stress_level, extracted_tags_json, biological_insight, metrics_json, pulse_payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, '{}', ?, ?)`
      )
      .bind(
        createId('avc'),
        user.id,
        rawText,
        sensoryState === 'sos' ? 5 : sensoryState === 'sede_extrema' ? 4 : 2,
        JSON.stringify(triggers),
        insight,
        JSON.stringify(pulseSnapshot),
        nowIso
      )
      .run();

    if (pointsAwarded > 0) {
      await recordVitalityLog(db, {
        userId: user.id,
        actionType: 'daily_pulse',
        points: pointsAwarded,
        loggedDate: logicalToday,
        createdAt: nowIso,
      });
    }

    return NextResponse.json({
      ok: true,
      pointsAwarded,
      plantPoints: nextPoints,
      pulseSnapshot,
      insight,
    });
  }

  // General profile patch
  const nextActivePlaylistId =
    body.activePlaylistId === null
      ? null
      : typeof body.activePlaylistId === 'string'
      ? body.activePlaylistId.trim() || null
      : profile.activePlaylistId;

  const nextCustomIds = Array.isArray(body.todayCustomProductIds)
    ? body.todayCustomProductIds.filter((id): id is string => typeof id === 'string')
    : profile.todayCustomProductIds;

  let nextFaceZones: FaceZonesMap = { ...profile.faceZones };
  if (body.faceZones && typeof body.faceZones === 'object' && !Array.isArray(body.faceZones)) {
    nextFaceZones = { ...nextFaceZones, ...(body.faceZones as Partial<FaceZonesMap>) };
  }

  let nextShavedAt = profile.shavedAt;
  if (typeof body.shavedToday === 'boolean') {
    if (body.shavedToday) {
      nextShavedAt = nowIso;
      nextFaceZones.chin_jaw = 'shaved';
    } else {
      nextShavedAt = null;
      if (nextFaceZones.chin_jaw === 'shaved') {
        nextFaceZones.chin_jaw = 'stable';
      }
    }
  }

  const nextPlayerStep =
    body.activePlayerStep && typeof body.activePlayerStep === 'object'
      ? body.activePlayerStep
      : profile.activePlayerStep;

  const nextBarrierResting =
    typeof body.barrierResting === 'boolean' ? body.barrierResting : profile.barrierResting;

  const nextSkinType =
    typeof body.skinType === 'string' && VALID_SKIN_TYPES.has(body.skinType as SkinType)
      ? (body.skinType as SkinType)
      : profile.skinType;

  await db
    .prepare(
      `UPDATE avenca_profiles
          SET active_playlist_id = ?,
              today_custom_product_ids_json = ?,
              face_zones_json = ?,
              shaved_at = ?,
              active_player_step_json = ?,
              barrier_resting = ?,
              skin_type = ?,
              updated_at = ?
        WHERE user_id = ?`
    )
    .bind(
      nextActivePlaylistId,
      JSON.stringify(nextCustomIds),
      JSON.stringify(nextFaceZones),
      nextShavedAt,
      JSON.stringify(nextPlayerStep),
      nextBarrierResting ? 1 : 0,
      nextSkinType,
      nowIso,
      user.id
    )
    .run();

  const updated = await ensureAvencaProfile(db, user.id);
  return NextResponse.json({ ok: true, profile: updated });
}
