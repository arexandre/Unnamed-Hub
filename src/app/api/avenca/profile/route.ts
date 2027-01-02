import { NextResponse } from 'next/server';
import { requirePersonalAuth } from '@/core/auth/serverAuth';
import { SPF_MAX_DAILY, VITALITY_POINTS } from '@/core/avenca/clinicalEngine';
import { extractClinicalTags } from '@/core/avenca/clinicalTriage';
import { ensureAvencaProfile, recordVitalityLog } from '@/core/avenca/d1Store';
import type {
  CyclePhase,
  EventPrepState,
  FaceZonesMap,
  HormonalProfile,
  HotShowerSensitivity,
  SkinType,
  TravelScenario,
} from '@/core/avenca/types';
import { createId } from '@/core/id';
import { getLogicalDate } from '@/core/time';

export const dynamic = 'force-dynamic';

const VALID_SKIN_TYPES = new Set<SkinType>(['mista', 'oleosa', 'seca', 'sensivel', 'normal']);
const VALID_HORMONAL = new Set<HormonalProfile>(['estrogen', 'testosterone', 'transition']);
const VALID_CYCLE_PHASES = new Set<CyclePhase>(['folicular', 'ovulatoria', 'lutea', 'menstrual']);
const VALID_HOT_SHOWER = new Set<HotShowerSensitivity>(['baixa', 'moderada', 'alta', 'critica']);
const VALID_TRAVEL_SCENARIOS = new Set<TravelScenario>(['mountain_cold', 'coastal_uv', 'arid_ac']);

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
    bodySkinType?: unknown;
    skinToneLabel?: unknown;
    city?: unknown;
    menstruates?: unknown;
    hormonalProfile?: unknown;
    cyclePhase?: unknown;
    hotShowerSensitivity?: unknown;
    suspectedConditions?: unknown;
    travelMode?: unknown;
    travelScenario?: unknown;
    eventPrep?: unknown;
    masterAnamnesis?: unknown;
    readNotificationIds?: unknown;
    markReadNotificationId?: unknown;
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

  // Action 2: Quick Pulse of the Day (+10 pts 1x/day + context entry with NLP tags)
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

    const extractedTags = extractClinicalTags({
      text: rawText,
      triggers,
      sensoryState,
      menstruates: profile.menstruates,
      hotShowerSensitivity: profile.hotShowerSensitivity,
    });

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
        JSON.stringify(extractedTags),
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
      extractedTags,
      insight,
    });
  }

  // General profile patch (8A + 8B fields)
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
  } else if (
    body.faceZones &&
    typeof body.faceZones === 'object' &&
    (body.faceZones as Partial<FaceZonesMap>).chin_jaw === 'shaved' &&
    profile.faceZones.chin_jaw !== 'shaved'
  ) {
    nextShavedAt = nowIso;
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

  const nextBodySkinType =
    typeof body.bodySkinType === 'string' ? body.bodySkinType.trim().slice(0, 40) : profile.bodySkinType;
  const nextSkinToneLabel =
    typeof body.skinToneLabel === 'string' ? body.skinToneLabel.trim().slice(0, 60) : profile.skinToneLabel;
  const nextCity =
    typeof body.city === 'string' ? body.city.trim().slice(0, 80) : profile.city;
  const nextMenstruates =
    typeof body.menstruates === 'boolean' ? body.menstruates : profile.menstruates;
  const nextHormonal =
    typeof body.hormonalProfile === 'string' && VALID_HORMONAL.has(body.hormonalProfile as HormonalProfile)
      ? (body.hormonalProfile as HormonalProfile)
      : profile.hormonalProfile;
  const nextCyclePhase =
    typeof body.cyclePhase === 'string' && VALID_CYCLE_PHASES.has(body.cyclePhase as CyclePhase)
      ? (body.cyclePhase as CyclePhase)
      : profile.cyclePhase;
  const nextHotShower =
    typeof body.hotShowerSensitivity === 'string' &&
    VALID_HOT_SHOWER.has(body.hotShowerSensitivity as HotShowerSensitivity)
      ? (body.hotShowerSensitivity as HotShowerSensitivity)
      : profile.hotShowerSensitivity;
  const nextSuspectedConditions = Array.isArray(body.suspectedConditions)
    ? body.suspectedConditions.filter((c): c is string => typeof c === 'string').slice(0, 12)
    : profile.suspectedConditions;
  const nextTravelMode =
    typeof body.travelMode === 'boolean' ? body.travelMode : profile.travelMode;
  const nextTravelScenario =
    typeof body.travelScenario === 'string' &&
    VALID_TRAVEL_SCENARIOS.has(body.travelScenario as TravelScenario)
      ? (body.travelScenario as TravelScenario)
      : profile.travelScenario;

  const nextEventPrep: EventPrepState =
    body.eventPrep && typeof body.eventPrep === 'object' && !Array.isArray(body.eventPrep)
      ? (body.eventPrep as EventPrepState)
      : profile.eventPrep;

  const nextMasterAnamnesis =
    body.masterAnamnesis &&
    typeof body.masterAnamnesis === 'object' &&
    !Array.isArray(body.masterAnamnesis)
      ? (body.masterAnamnesis as Record<string, unknown>)
      : profile.masterAnamnesis;

  let nextReadNotificationIds = profile.readNotificationIds;
  if (Array.isArray(body.readNotificationIds)) {
    nextReadNotificationIds = Array.from(
      new Set(body.readNotificationIds.filter((x): x is string => typeof x === 'string'))
    ).slice(0, 100);
  } else if (typeof body.markReadNotificationId === 'string' && body.markReadNotificationId.trim()) {
    nextReadNotificationIds = Array.from(
      new Set([...profile.readNotificationIds, body.markReadNotificationId.trim()])
    ).slice(0, 100);
  }

  await db
    .prepare(
      `UPDATE avenca_profiles
          SET city = ?,
              menstruates = ?,
              hormonal_profile = ?,
              cycle_phase = ?,
              skin_type = ?,
              body_skin_type = ?,
              skin_tone_label = ?,
              hot_shower_sensitivity = ?,
              suspected_conditions_json = ?,
              travel_mode = ?,
              travel_scenario = ?,
              active_playlist_id = ?,
              today_custom_product_ids_json = ?,
              face_zones_json = ?,
              shaved_at = ?,
              event_prep_json = ?,
              master_anamnesis_json = ?,
              active_player_step_json = ?,
              read_notification_ids_json = ?,
              barrier_resting = ?,
              updated_at = ?
        WHERE user_id = ?`
    )
    .bind(
      nextCity,
      nextMenstruates ? 1 : 0,
      nextHormonal,
      nextCyclePhase,
      nextSkinType,
      nextBodySkinType,
      nextSkinToneLabel,
      nextHotShower,
      JSON.stringify(nextSuspectedConditions),
      nextTravelMode ? 1 : 0,
      nextTravelScenario,
      nextActivePlaylistId,
      JSON.stringify(nextCustomIds),
      JSON.stringify(nextFaceZones),
      nextShavedAt,
      JSON.stringify(nextEventPrep),
      JSON.stringify(nextMasterAnamnesis),
      JSON.stringify(nextPlayerStep),
      JSON.stringify(nextReadNotificationIds),
      nextBarrierResting ? 1 : 0,
      nowIso,
      user.id
    )
    .run();

  const updated = await ensureAvencaProfile(db, user.id);
  return NextResponse.json({ ok: true, profile: updated });
}
