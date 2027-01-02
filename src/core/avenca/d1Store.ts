import type { D1Database } from '../db/d1';
import { createId } from '../id';
import {
  AVENCA_SHAPE_OVERRIDES_SETTING_KEY,
  isOverrideBottleStyle,
  parseDaysOfWeek,
  resolveEffectiveBottleStyle,
  sanitizeBottleShapeOverrides,
  type AvencaBottleShapeOverride,
  type AvencaBottleStyle,
  type AvencaBottleTone,
  type AvencaProductCategory,
  type AvencaProductStatus,
  type AvencaShift,
} from '../sprint4/avenca';
import type { D1AvencaLog, D1AvencaStep } from '../sprint4/types';
import {
  DEFAULT_FACE_ZONES,
  type ActivePlayerStepState,
  type AssessmentKind,
  type AvencaAssessment,
  type AvencaContextEntry,
  type AvencaDailyMission,
  type AvencaMedication,
  type AvencaPlaylist,
  type AvencaProductFull,
  type AvencaProfileState,
  type AvencaSharedConnection,
  type AvencaSosCrisis,
  type AvencaSosLog,
  type AvencaVitalityLog,
  type BodyZone,
  type CyclePhase,
  type EventPrepState,
  type FaceZonesMap,
  type GuardianAssessmentReport,
  type HormonalProfile,
  type HotShowerSensitivity,
  type PaoMonths,
  type QuickCheckinSnapshot,
  type SkinType,
  type TravelScenario,
  type UsagePeriod,
} from './types';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ProfileRow {
  user_id: string;
  city: string;
  menstruates: number;
  hormonal_profile: HormonalProfile;
  cycle_phase: CyclePhase;
  skin_type: SkinType;
  body_skin_type: string;
  skin_tone_label: string;
  hot_shower_sensitivity: HotShowerSensitivity;
  suspected_conditions_json: string;
  travel_mode: number;
  travel_scenario: TravelScenario;
  plant_streak_days: number;
  plant_growth_days: number;
  plant_points: number;
  last_checkin_date: string | null;
  spf_count_today: number;
  spf_date: string | null;
  shaved_at: string | null;
  thirsty: number;
  barrier_resting: number;
  active_playlist_id: string | null;
  today_custom_product_ids_json: string;
  face_zones_json: string;
  event_prep_json: string;
  last_quick_checkin_json: string;
  master_anamnesis_json: string;
  active_player_step_json: string;
  read_notification_ids_json: string;
  updated_at: string;
}

export async function ensureAvencaProfile(
  db: D1Database,
  userId: string
): Promise<AvencaProfileState> {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT OR IGNORE INTO avenca_profiles (user_id, updated_at)
       VALUES (?, ?)`
    )
    .bind(userId, nowIso)
    .run();

  const row = await db
    .prepare('SELECT * FROM avenca_profiles WHERE user_id = ?')
    .bind(userId)
    .first<ProfileRow>();

  if (!row) {
    return {
      userId,
      city: '',
      menstruates: false,
      hormonalProfile: 'testosterone',
      cyclePhase: 'folicular',
      skinType: 'mista',
      bodySkinType: 'normal',
      skinToneLabel: '',
      hotShowerSensitivity: 'moderada',
      suspectedConditions: [],
      travelMode: false,
      travelScenario: 'coastal_uv',
      plantStreakDays: 0,
      plantGrowthDays: 0,
      plantPoints: 0,
      lastCheckinDate: null,
      spfCountToday: 0,
      spfDate: null,
      shavedAt: null,
      thirsty: false,
      barrierResting: false,
      activePlaylistId: null,
      todayCustomProductIds: [],
      faceZones: { ...DEFAULT_FACE_ZONES },
      eventPrep: {},
      lastQuickCheckin: {},
      masterAnamnesis: {},
      activePlayerStep: {},
      readNotificationIds: [],
      updatedAt: nowIso,
    };
  }

  const parsedZones = safeJsonParse<Partial<FaceZonesMap>>(row.face_zones_json, {});
  return {
    userId: row.user_id,
    city: row.city ?? '',
    menstruates: row.menstruates === 1,
    hormonalProfile: row.hormonal_profile ?? 'testosterone',
    cyclePhase: row.cycle_phase ?? 'folicular',
    skinType: row.skin_type ?? 'mista',
    bodySkinType: row.body_skin_type ?? 'normal',
    skinToneLabel: row.skin_tone_label ?? '',
    hotShowerSensitivity: row.hot_shower_sensitivity ?? 'moderada',
    suspectedConditions: safeJsonParse<string[]>(row.suspected_conditions_json, []),
    travelMode: row.travel_mode === 1,
    travelScenario: row.travel_scenario ?? 'coastal_uv',
    plantStreakDays: Number(row.plant_streak_days ?? 0),
    plantGrowthDays: Number(row.plant_growth_days ?? 0),
    plantPoints: Number(row.plant_points ?? 0),
    lastCheckinDate: row.last_checkin_date ?? null,
    spfCountToday: Number(row.spf_count_today ?? 0),
    spfDate: row.spf_date ?? null,
    shavedAt: row.shaved_at ?? null,
    thirsty: row.thirsty === 1,
    barrierResting: row.barrier_resting === 1,
    activePlaylistId: row.active_playlist_id ?? null,
    todayCustomProductIds: safeJsonParse<string[]>(row.today_custom_product_ids_json, []),
    faceZones: { ...DEFAULT_FACE_ZONES, ...parsedZones },
    eventPrep: safeJsonParse<EventPrepState>(row.event_prep_json, {}),
    lastQuickCheckin: safeJsonParse<QuickCheckinSnapshot>(row.last_quick_checkin_json, {}),
    masterAnamnesis: safeJsonParse<Record<string, unknown>>(row.master_anamnesis_json, {}),
    activePlayerStep: safeJsonParse<ActivePlayerStepState>(row.active_player_step_json, {}),
    readNotificationIds: safeJsonParse<string[]>(row.read_notification_ids_json, []),
    updatedAt: row.updated_at,
  };
}

interface JoinedProductRow {
  id: string;
  user_id: string;
  name: string;
  brand: string;
  category: AvencaProductCategory;
  bottle_style: AvencaBottleStyle;
  bottle_tone: AvencaBottleTone;
  status: AvencaProductStatus;
  opened_at: string | null;
  expires_at: string | null;
  restock_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
  volume: string | null;
  body_zone: BodyZone | null;
  accent_color: string | null;
  active_ingredient: string | null;
  key_actives_json: string | null;
  usage_period_json: string | null;
  intensity_level: number | null;
  intensity_pending_ai: number | null;
  wait_time_seconds: number | null;
  in_routine: number | null;
  usage_count: number | null;
  pao_months: number | null;
  is_holy_grail: number | null;
  is_shared: number | null;
  quarantined: number | null;
  incompatible_reason: string | null;
  incompatible_at: string | null;
  restocked_at: string | null;
}

export function mapJoinedProduct(r: JoinedProductRow): AvencaProductFull {
  const rawPao = Number(r.pao_months ?? 12);
  const paoMonths: PaoMonths = rawPao === 3 || rawPao === 6 ? rawPao : 12;
  const rawIntensity = Number(r.intensity_level ?? 1);
  const intensityLevel: 1 | 2 | 3 = rawIntensity === 3 ? 3 : rawIntensity === 2 ? 2 : 1;

  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    brand: r.brand ?? '',
    category: r.category,
    bottleStyle: r.bottle_style,
    bottleTone: r.bottle_tone,
    status: r.status,
    openedAt: r.opened_at,
    expiresAt: r.expires_at,
    restockCount: Number(r.restock_count ?? 0),
    notes: r.notes ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    volume: r.volume || '30ml',
    bodyZone: r.body_zone ?? 'face',
    accentColor: r.accent_color ?? null,
    activeIngredient: r.active_ingredient ?? '',
    keyActives: safeJsonParse<string[]>(r.key_actives_json, []),
    usagePeriod: safeJsonParse<UsagePeriod[]>(r.usage_period_json, ['daily']),
    intensityLevel,
    intensityPendingAi: r.intensity_pending_ai === 1,
    waitTimeSeconds: Number(r.wait_time_seconds ?? 0),
    inRoutine: r.in_routine === null ? true : r.in_routine === 1,
    usageCount: Number(r.usage_count ?? 0),
    paoMonths,
    isHolyGrail: r.is_holy_grail === 1,
    isShared: r.is_shared === 1,
    quarantined: r.quarantined === 1,
    incompatibleReason: r.incompatible_reason ?? '',
    incompatibleAt: r.incompatible_at ?? null,
    restockedAt: r.restocked_at ?? null,
  };
}

export async function loadProductShapeOverrides(
  db: D1Database,
  userId: string
): Promise<Record<string, AvencaBottleShapeOverride>> {
  const row = await db
    .prepare(
      `SELECT value_json
         FROM settings_entries
        WHERE layer = 'user_pref'
          AND user_id = ?
          AND setting_key = ?
        LIMIT 1`
    )
    .bind(userId, AVENCA_SHAPE_OVERRIDES_SETTING_KEY)
    .first<{ value_json: string }>();

  return row ? sanitizeBottleShapeOverrides(row.value_json) : {};
}

export async function setProductShapeOverride(
  db: D1Database,
  userId: string,
  productId: string,
  style: AvencaBottleStyle | null
): Promise<void> {
  const current = await loadProductShapeOverrides(db, userId);
  const hadOverride = productId in current;
  const shouldStore = style !== null && isOverrideBottleStyle(style);

  if (!shouldStore && !hadOverride) return;
  if (shouldStore && current[productId] === style) return;

  const next = { ...current };
  if (shouldStore) {
    next[productId] = style;
  } else {
    delete next[productId];
  }

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO settings_entries
         (id, layer, user_id, setting_key, value_json, locked_by_admin, updated_at)
       VALUES (?, 'user_pref', ?, ?, ?, 0, ?)
       ON CONFLICT(layer, COALESCE(user_id, '__global__'), setting_key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at = excluded.updated_at`
    )
    .bind(
      createId('set'),
      userId,
      AVENCA_SHAPE_OVERRIDES_SETTING_KEY,
      JSON.stringify(next),
      nowIso
    )
    .run();
}

export async function loadUserProductsFull(
  db: D1Database,
  userId: string
): Promise<AvencaProductFull[]> {
  const [res, overrides] = await Promise.all([
    db
      .prepare(
        `SELECT p.*,
                m.volume, m.body_zone, m.accent_color, m.active_ingredient,
                m.key_actives_json, m.usage_period_json, m.intensity_level,
                m.intensity_pending_ai, m.wait_time_seconds, m.in_routine,
                m.usage_count, m.pao_months, m.is_holy_grail, m.is_shared,
                m.quarantined, m.incompatible_reason, m.incompatible_at, m.restocked_at
           FROM avenca_products p
           LEFT JOIN avenca_product_meta m
             ON m.product_id = p.id AND m.user_id = p.user_id
          WHERE p.user_id = ?
          ORDER BY
            COALESCE(m.quarantined, 0) ASC,
            CASE p.status WHEN 'active' THEN 0 WHEN 'low' THEN 1 ELSE 2 END,
            p.name ASC`
      )
      .bind(userId)
      .all<JoinedProductRow>(),
    loadProductShapeOverrides(db, userId),
  ]);

  return (res.results ?? []).map((row) => {
    const mapped = mapJoinedProduct(row);
    return {
      ...mapped,
      bottleStyle: resolveEffectiveBottleStyle(mapped.bottleStyle, mapped.id, overrides),
    };
  });
}

interface PlaylistRow {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  subtitle: string;
  focus: string;
  scope: 'face' | 'body' | 'full';
  recommended_turn: 'morning' | 'night' | 'any';
  is_system_default: number;
  created_at: string;
  updated_at: string;
}

interface PlaylistProductRow {
  playlist_id: string;
  product_id: string;
  step_order: number;
}

export async function loadUserPlaylists(
  db: D1Database,
  userId: string
): Promise<AvencaPlaylist[]> {
  const [plRes, itemsRes] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM avenca_playlists
          WHERE user_id = ?
          ORDER BY is_system_default DESC, created_at ASC`
      )
      .bind(userId)
      .all<PlaylistRow>(),
    db
      .prepare(
        `SELECT playlist_id, product_id, step_order
           FROM avenca_playlist_products
          WHERE user_id = ?
          ORDER BY step_order ASC, created_at ASC`
      )
      .bind(userId)
      .all<PlaylistProductRow>(),
  ]);

  const byPlaylist = new Map<string, string[]>();
  for (const row of itemsRes.results ?? []) {
    const arr = byPlaylist.get(row.playlist_id) ?? [];
    arr.push(row.product_id);
    byPlaylist.set(row.playlist_id, arr);
  }

  return (plRes.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    slug: r.slug,
    name: r.name,
    subtitle: r.subtitle ?? '',
    focus: r.focus ?? '',
    scope: r.scope ?? 'face',
    recommendedTurn: r.recommended_turn ?? 'any',
    isSystemDefault: r.is_system_default === 1,
    productIds: byPlaylist.get(r.id) ?? [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function upsertProductMeta(
  db: D1Database,
  input: {
    productId: string;
    userId: string;
    volume?: string;
    bodyZone?: BodyZone;
    accentColor?: string | null;
    activeIngredient?: string;
    keyActives?: string[];
    usagePeriod?: UsagePeriod[];
    intensityLevel?: 1 | 2 | 3;
    intensityPendingAi?: boolean;
    waitTimeSeconds?: number;
    inRoutine?: boolean;
    usageCount?: number;
    paoMonths?: PaoMonths;
    isHolyGrail?: boolean;
    isShared?: boolean;
    quarantined?: boolean;
    incompatibleReason?: string;
    incompatibleAt?: string | null;
    restockedAt?: string | null;
  }
) {
  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO avenca_product_meta (
         product_id, user_id, volume, body_zone, accent_color, active_ingredient,
         key_actives_json, usage_period_json, intensity_level, intensity_pending_ai,
         wait_time_seconds, in_routine, usage_count, pao_months, is_holy_grail,
         is_shared, quarantined, incompatible_reason, incompatible_at, restocked_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET
         volume = excluded.volume,
         body_zone = excluded.body_zone,
         accent_color = excluded.accent_color,
         active_ingredient = excluded.active_ingredient,
         key_actives_json = excluded.key_actives_json,
         usage_period_json = excluded.usage_period_json,
         intensity_level = excluded.intensity_level,
         intensity_pending_ai = excluded.intensity_pending_ai,
         wait_time_seconds = excluded.wait_time_seconds,
         in_routine = excluded.in_routine,
         usage_count = excluded.usage_count,
         pao_months = excluded.pao_months,
         is_holy_grail = excluded.is_holy_grail,
         is_shared = excluded.is_shared,
         quarantined = excluded.quarantined,
         incompatible_reason = excluded.incompatible_reason,
         incompatible_at = excluded.incompatible_at,
         restocked_at = excluded.restocked_at,
         updated_at = excluded.updated_at`
    )
    .bind(
      input.productId,
      input.userId,
      input.volume ?? '30ml',
      input.bodyZone ?? 'face',
      input.accentColor ?? null,
      input.activeIngredient ?? '',
      JSON.stringify(input.keyActives ?? []),
      JSON.stringify(input.usagePeriod ?? ['daily']),
      input.intensityLevel ?? 1,
      input.intensityPendingAi ? 1 : 0,
      Math.max(0, Math.round(input.waitTimeSeconds ?? 0)),
      input.inRoutine === false ? 0 : 1,
      Math.max(0, Math.round(input.usageCount ?? 0)),
      input.paoMonths ?? 12,
      input.isHolyGrail ? 1 : 0,
      input.isShared ? 1 : 0,
      input.quarantined ? 1 : 0,
      input.incompatibleReason ?? '',
      input.incompatibleAt ?? null,
      input.restockedAt ?? null,
      nowIso
    )
    .run();
}

export async function recordVitalityLog(
  db: D1Database,
  input: {
    userId: string;
    actionType: AvencaVitalityLog['actionType'];
    points: number;
    loggedDate: string;
    habitEventId?: string | null;
    createdAt?: string;
  }
): Promise<string> {
  const id = createId('avv');
  const createdAt = input.createdAt ?? new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO avenca_vitality_logs
         (id, user_id, action_type, points, logged_date, habit_event_id, deleted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`
    )
    .bind(
      id,
      input.userId,
      input.actionType,
      Math.round(input.points),
      input.loggedDate,
      input.habitEventId ?? null,
      createdAt
    )
    .run();
  return id;
}

interface StepRow {
  id: string;
  user_id: string;
  product_id: string;
  product_name: string;
  product_brand: string;
  product_category: AvencaProductCategory;
  bottle_style: AvencaBottleStyle;
  bottle_tone: AvencaBottleTone;
  product_status: AvencaProductStatus;
  shift: AvencaShift;
  step_order: number;
  days_of_week_json: string;
  wait_seconds: number;
  instruction: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface LogRow {
  id: string;
  business_date: string;
  shift: AvencaShift;
  completed_step_ids_json: string;
  notes: string;
  habit_event_id: string | null;
  created_at: string;
  updated_at: string;
}

export async function loadStepsAndLogs(db: D1Database, userId: string): Promise<{
  steps: D1AvencaStep[];
  logs: D1AvencaLog[];
}> {
  const [stepsRes, logsRes, overrides] = await Promise.all([
    db
      .prepare(
        `SELECT s.id, s.user_id, s.product_id, s.shift, s.step_order, s.days_of_week_json,
                s.wait_seconds, s.instruction, s.is_active, s.created_at, s.updated_at,
                p.name AS product_name, p.brand AS product_brand, p.category AS product_category,
                p.bottle_style, p.bottle_tone, p.status AS product_status
           FROM avenca_routine_steps s
           INNER JOIN avenca_products p ON p.id = s.product_id AND p.user_id = s.user_id
          WHERE s.user_id = ? AND p.status != 'archived'
          ORDER BY s.shift ASC, s.step_order ASC, s.created_at ASC`
      )
      .bind(userId)
      .all<StepRow>(),
    db
      .prepare(
        `SELECT id, business_date, shift, completed_step_ids_json, notes, habit_event_id, created_at, updated_at
           FROM avenca_logs
          WHERE user_id = ? AND deleted_at IS NULL
          ORDER BY business_date DESC, created_at DESC
          LIMIT 90`
      )
      .bind(userId)
      .all<LogRow>(),
    loadProductShapeOverrides(db, userId),
  ]);

  const steps: D1AvencaStep[] = (stepsRes.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    productId: r.product_id,
    productName: r.product_name,
    productBrand: r.product_brand ?? '',
    productCategory: r.product_category,
    bottleStyle: resolveEffectiveBottleStyle(r.bottle_style, r.product_id, overrides),
    bottleTone: r.bottle_tone,
    productStatus: r.product_status,
    shift: r.shift,
    stepOrder: Number(r.step_order ?? 0),
    daysOfWeek: parseDaysOfWeek(r.days_of_week_json),
    waitSeconds: Number(r.wait_seconds ?? 0),
    instruction: r.instruction ?? '',
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const logs: D1AvencaLog[] = (logsRes.results ?? []).map((r) => {
    const parsed = safeJsonParse<unknown[]>(r.completed_step_ids_json, []);
    return {
      id: r.id,
      businessDate: r.business_date,
      shift: r.shift,
      completedStepIds: Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [],
      notes: r.notes ?? '',
      habitEventId: r.habit_event_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  return { steps, logs };
}

export async function loadActiveSosCrisis(
  db: D1Database,
  userId: string
): Promise<AvencaSosCrisis | null> {
  const row = await db
    .prepare(
      `SELECT id, user_id, is_active, target_zone, reason, day_current, day_total, started_at, resolved_at
         FROM avenca_sos_crises
        WHERE user_id = ? AND is_active = 1
        ORDER BY started_at DESC
        LIMIT 1`
    )
    .bind(userId)
    .first<{
      id: string;
      user_id: string;
      is_active: number;
      target_zone: 'face' | 'body';
      reason: string;
      day_current: number;
      day_total: number;
      started_at: string;
      resolved_at: string | null;
    }>();

  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    isActive: row.is_active === 1,
    targetZone: row.target_zone,
    reason: row.reason,
    dayCurrent: Number(row.day_current ?? 1),
    dayTotal: Number(row.day_total ?? 5),
    startedAt: row.started_at,
    resolvedAt: row.resolved_at,
  };
}

export async function loadUserMedications(
  db: D1Database,
  userId: string
): Promise<AvencaMedication[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, name, category, photosensitive_alert, barrier_impact, active, created_at
         FROM avenca_medications
        WHERE user_id = ? AND active = 1
        ORDER BY created_at DESC`
    )
    .bind(userId)
    .all<{
      id: string;
      user_id: string;
      name: string;
      category: string;
      photosensitive_alert: number;
      barrier_impact: string;
      active: number;
      created_at: string;
    }>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    category: r.category,
    photosensitiveAlert: r.photosensitive_alert === 1,
    barrierImpact: r.barrier_impact ?? '',
    active: r.active === 1,
    createdAt: r.created_at,
  }));
}

export async function loadRecentVitalityAndContext(
  db: D1Database,
  userId: string,
  vitalityLimit = 30
): Promise<{
  vitalityLogs: AvencaVitalityLog[];
  contextEntries: AvencaContextEntry[];
}> {
  const [vitRes, ctxRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, user_id, action_type, points, logged_date, habit_event_id, created_at
           FROM avenca_vitality_logs
          WHERE user_id = ? AND deleted_at IS NULL
          ORDER BY created_at DESC
          LIMIT ?`
      )
      .bind(userId, vitalityLimit)
      .all<{
        id: string;
        user_id: string;
        action_type: AvencaVitalityLog['actionType'];
        points: number;
        logged_date: string;
        habit_event_id: string | null;
        created_at: string;
      }>(),
    db
      .prepare(
        `SELECT id, user_id, raw_text, stress_level, extracted_tags_json, biological_insight, metrics_json, pulse_payload_json, created_at
           FROM avenca_context_entries
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 20`
      )
      .bind(userId)
      .all<{
        id: string;
        user_id: string;
        raw_text: string;
        stress_level: number;
        extracted_tags_json: string;
        biological_insight: string;
        metrics_json: string;
        pulse_payload_json: string;
        created_at: string;
      }>(),
  ]);

  return {
    vitalityLogs: (vitRes.results ?? []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      actionType: r.action_type,
      points: Number(r.points ?? 0),
      loggedDate: r.logged_date,
      habitEventId: r.habit_event_id,
      createdAt: r.created_at,
    })),
    contextEntries: (ctxRes.results ?? []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      rawText: r.raw_text ?? '',
      stressLevel: Number(r.stress_level ?? 3),
      extractedTags: safeJsonParse<string[]>(r.extracted_tags_json, []),
      biologicalInsight: r.biological_insight ?? '',
      metrics: safeJsonParse<Record<string, unknown>>(r.metrics_json, {}),
      pulsePayload: safeJsonParse<Record<string, unknown>>(r.pulse_payload_json, {}),
      createdAt: r.created_at,
    })),
  };
}

export async function loadUserAssessments(
  db: D1Database,
  userId: string
): Promise<AvencaAssessment[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, kind, title, summary, metrics_json, guardian_report_json,
              accepted_cultivation_pact, submitted_at, created_at
         FROM avenca_assessments
        WHERE user_id = ?
        ORDER BY submitted_at DESC, created_at DESC
        LIMIT 50`
    )
    .bind(userId)
    .all<{
      id: string;
      user_id: string;
      kind: AssessmentKind;
      title: string;
      summary: string;
      metrics_json: string;
      guardian_report_json: string;
      accepted_cultivation_pact: number;
      submitted_at: string;
      created_at: string;
    }>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    kind: r.kind,
    title: r.title,
    summary: r.summary ?? '',
    metrics: safeJsonParse<Record<string, unknown>>(r.metrics_json, {}),
    guardianReport: safeJsonParse<GuardianAssessmentReport>(r.guardian_report_json, {
      diagnosticoBarreira: '',
      planoAcao7Dias: [],
      alertasQuimicos: [],
    }),
    acceptedCultivationPact: r.accepted_cultivation_pact === 1,
    submittedAt: r.submitted_at,
    createdAt: r.created_at,
  }));
}

export async function loadDailyMissions(
  db: D1Database,
  userId: string,
  missionDate: string
): Promise<AvencaDailyMission[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, mission_key, title, points, icon, completed, mission_date, completed_at, created_at
         FROM avenca_daily_missions
        WHERE user_id = ? AND mission_date = ?
        ORDER BY created_at ASC`
    )
    .bind(userId, missionDate)
    .all<{
      id: string;
      user_id: string;
      mission_key: string;
      title: string;
      points: number;
      icon: 'sun' | 'droplets' | 'moon';
      completed: number;
      mission_date: string;
      completed_at: string | null;
      created_at: string;
    }>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    missionKey: r.mission_key,
    title: r.title,
    points: Number(r.points ?? 10),
    icon: r.icon ?? 'sun',
    completed: r.completed === 1,
    missionDate: r.mission_date,
    completedAt: r.completed_at,
    createdAt: r.created_at,
  }));
}

export async function syncWellnessMissionsToDb(
  db: D1Database,
  userId: string,
  missionDate: string,
  missions: ReadonlyArray<{
    missionKey: string;
    title: string;
    points: number;
    icon: 'sun' | 'droplets' | 'moon';
    completed: boolean;
  }>
): Promise<AvencaDailyMission[]> {
  const nowIso = new Date().toISOString();
  const existing = await loadDailyMissions(db, userId, missionDate);
  const existingByKey = new Map(existing.map((m) => [m.missionKey, m]));

  for (const m of missions) {
    const prev = existingByKey.get(m.missionKey);
    const shouldComplete = m.completed || Boolean(prev?.completed);
    const completedAt = shouldComplete ? prev?.completedAt ?? nowIso : null;
    if (!prev) {
      await db
        .prepare(
          `INSERT OR IGNORE INTO avenca_daily_missions
             (id, user_id, mission_key, title, points, icon, completed, mission_date, completed_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          createId('avm'),
          userId,
          m.missionKey,
          m.title,
          m.points,
          m.icon,
          shouldComplete ? 1 : 0,
          missionDate,
          completedAt,
          nowIso
        )
        .run();
    } else if (shouldComplete && !prev.completed) {
      await db
        .prepare(
          `UPDATE avenca_daily_missions
              SET completed = 1, completed_at = ?
            WHERE id = ? AND user_id = ?`
        )
        .bind(nowIso, prev.id, userId)
        .run();
      await recordVitalityLog(db, {
        userId,
        actionType: 'daily_mission',
        points: m.points,
        loggedDate: missionDate,
        createdAt: nowIso,
      });
      await db
        .prepare(
          `UPDATE avenca_profiles
              SET plant_points = plant_points + ?, updated_at = ?
            WHERE user_id = ?`
        )
        .bind(m.points, nowIso, userId)
        .run();
    }
  }

  return loadDailyMissions(db, userId, missionDate);
}

export async function loadSosLogsPaginated(
  db: D1Database,
  userId: string,
  page = 1,
  limit = 10
): Promise<{ logs: AvencaSosLog[]; total: number; page: number; totalPages: number }> {
  const safeLimit = Math.max(1, Math.min(50, limit));
  const safePage = Math.max(1, page);
  const offset = (safePage - 1) * safeLimit;

  const [countRow, rowsRes] = await Promise.all([
    db
      .prepare('SELECT COUNT(*) AS total FROM avenca_sos_logs WHERE user_id = ?')
      .bind(userId)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT id, crisis_id, user_id, target_zone, severity, symptoms_json, what_happened,
                duration_label, note, clinical_payload_json, created_at
           FROM avenca_sos_logs
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT ? OFFSET ?`
      )
      .bind(userId, safeLimit, offset)
      .all<{
        id: string;
        crisis_id: string | null;
        user_id: string;
        target_zone: 'face' | 'body';
        severity: number;
        symptoms_json: string;
        what_happened: string;
        duration_label: string;
        note: string;
        clinical_payload_json: string;
        created_at: string;
      }>(),
  ]);

  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  const logs: AvencaSosLog[] = (rowsRes.results ?? []).map((r) => ({
    id: r.id,
    crisisId: r.crisis_id,
    userId: r.user_id,
    targetZone: r.target_zone,
    severity: Number(r.severity ?? 1),
    symptoms: safeJsonParse<string[]>(r.symptoms_json, []),
    whatHappened: r.what_happened ?? '',
    durationLabel: r.duration_label ?? '',
    note: r.note ?? '',
    clinicalPayload: safeJsonParse<Record<string, unknown>>(r.clinical_payload_json, {}),
    createdAt: r.created_at,
  }));

  return { logs, total, page: safePage, totalPages };
}

export async function loadSharedConnections(
  db: D1Database,
  userId: string
): Promise<AvencaSharedConnection[]> {
  const res = await db
    .prepare(
      `SELECT id, user_id, friend_user_id, friend_name, friend_skin_type, notes, status, created_at
         FROM avenca_shared_connections
        WHERE user_id = ? AND status != 'revoked'
        ORDER BY created_at DESC`
    )
    .bind(userId)
    .all<{
      id: string;
      user_id: string;
      friend_user_id: string | null;
      friend_name: string;
      friend_skin_type: SkinType;
      notes: string;
      status: 'pending' | 'accepted' | 'revoked';
      created_at: string;
    }>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    friendUserId: r.friend_user_id,
    friendName: r.friend_name,
    friendSkinType: r.friend_skin_type ?? 'mista',
    notes: r.notes ?? '',
    status: r.status ?? 'accepted',
    createdAt: r.created_at,
  }));
}
