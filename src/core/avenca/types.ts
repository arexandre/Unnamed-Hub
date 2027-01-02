import type {
  AvencaBottleStyle,
  AvencaBottleTone,
  AvencaProductCategory,
  AvencaProductStatus,
  AvencaShift,
} from '../sprint4/avenca';
import type { D1AvencaLog, D1AvencaProduct, D1AvencaStep } from '../sprint4/types';

export type {
  AvencaBottleStyle,
  AvencaBottleTone,
  AvencaProductCategory,
  AvencaProductStatus,
  AvencaShift,
  D1AvencaLog,
  D1AvencaProduct,
  D1AvencaStep,
};

export type AvencaSubview =
  | 'hoje'
  | 'bancada'
  | 'playlists'
  | 'rotina'
  | 'sos'
  | 'perfil'
  | 'estatisticas'
  | 'ajustes';

export type SkinType = 'mista' | 'oleosa' | 'seca' | 'sensivel' | 'normal';

export const SKIN_TYPE_LABELS: Record<SkinType, string> = {
  mista: 'Mista',
  oleosa: 'Oleosa',
  seca: 'Seca',
  sensivel: 'Sensível',
  normal: 'Normal',
};

export type HormonalProfile = 'estrogen' | 'testosterone' | 'transition';
export type CyclePhase = 'folicular' | 'ovulatoria' | 'lutea' | 'menstrual';
export type HotShowerSensitivity = 'baixa' | 'moderada' | 'alta' | 'critica';
export type TravelScenario = 'mountain_cold' | 'coastal_uv' | 'arid_ac';
export type BodyZone = 'face' | 'body' | 'face_body' | 'targeted';
export type UsagePeriod = 'day' | 'night' | 'morning' | 'daily' | 'weekly' | 'occasional';
export type PaoMonths = 3 | 6 | 12;

export type FaceZoneKey =
  | 'forehead'
  | 'eyes'
  | 'nose'
  | 'cheeks'
  | 'upper_lip'
  | 'chin_jaw'
  | 'neck';

export type FaceZoneState =
  | 'stable'
  | 'shaved'
  | 'folliculitis'
  | 'irritated'
  | 'dry'
  | 'oily';

export type FaceZonesMap = Record<FaceZoneKey, FaceZoneState>;

export const DEFAULT_FACE_ZONES: FaceZonesMap = {
  forehead: 'stable',
  eyes: 'stable',
  nose: 'stable',
  cheeks: 'stable',
  upper_lip: 'stable',
  chin_jaw: 'stable',
  neck: 'stable',
};

export type PlantStage = 'seed' | 'sprout' | 'growing' | 'radiant' | 'thirsty';

export interface EventPrepState {
  active?: boolean;
  eventTitle?: string;
  eventDate?: string;
  focusNote?: string;
}

export interface QuickCheckinSnapshot {
  sensoryState?: 'equilibrada' | 'sede_extrema' | 'pico_oleo' | 'sos';
  triggers?: string[];
  loggedDate?: string;
  updatedAt?: string;
}

export interface ActivePlayerStepState {
  shift?: import('../sprint4/avenca').AvencaShift;
  playlistId?: string | null;
  stepIndex?: number;
  productId?: string;
  businessDate?: string;
  updatedAt?: string;
}

export interface AvencaProfileState {
  userId: string;
  city: string;
  menstruates: boolean;
  hormonalProfile: HormonalProfile;
  cyclePhase: CyclePhase;
  skinType: SkinType;
  bodySkinType: string;
  skinToneLabel: string;
  hotShowerSensitivity: HotShowerSensitivity;
  suspectedConditions: string[];
  travelMode: boolean;
  travelScenario: TravelScenario;
  plantStreakDays: number;
  plantGrowthDays: number;
  plantPoints: number;
  lastCheckinDate: string | null;
  spfCountToday: number;
  spfDate: string | null;
  shavedAt: string | null;
  thirsty: boolean;
  barrierResting: boolean;
  activePlaylistId: string | null;
  todayCustomProductIds: string[];
  faceZones: FaceZonesMap;
  eventPrep: EventPrepState;
  lastQuickCheckin: QuickCheckinSnapshot;
  masterAnamnesis: Record<string, unknown>;
  activePlayerStep: ActivePlayerStepState;
  readNotificationIds: string[];
  updatedAt: string;
}

export interface AvencaProductFull {
  id: string;
  userId: string;
  name: string;
  brand: string;
  category: import('../sprint4/avenca').AvencaProductCategory;
  bottleStyle: import('../sprint4/avenca').AvencaBottleStyle;
  bottleTone: import('../sprint4/avenca').AvencaBottleTone;
  status: import('../sprint4/avenca').AvencaProductStatus;
  openedAt: string | null;
  expiresAt: string | null;
  restockCount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  // Satellite meta (avenca_product_meta)
  volume: string;
  bodyZone: BodyZone;
  accentColor: string | null;
  activeIngredient: string;
  keyActives: string[];
  usagePeriod: UsagePeriod[];
  intensityLevel: 1 | 2 | 3;
  intensityPendingAi: boolean;
  waitTimeSeconds: number;
  inRoutine: boolean;
  usageCount: number;
  paoMonths: PaoMonths;
  isHolyGrail: boolean;
  isShared: boolean;
  quarantined: boolean;
  incompatibleReason: string;
  incompatibleAt: string | null;
  restockedAt: string | null;
}

export interface AvencaPlaylist {
  id: string;
  userId: string;
  slug: string;
  name: string;
  subtitle: string;
  focus: string;
  scope: 'face' | 'body' | 'full';
  recommendedTurn: 'morning' | 'night' | 'any';
  isSystemDefault: boolean;
  productIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AvencaSosCrisis {
  id: string;
  userId: string;
  isActive: boolean;
  targetZone: 'face' | 'body';
  reason: string;
  dayCurrent: number;
  dayTotal: number;
  crisisStartLogId?: string | null;
  clinicalPayload?: Record<string, unknown>;
  startedAt: string;
  resolvedAt: string | null;
}

export interface AvencaSosLog {
  id: string;
  crisisId: string | null;
  userId: string;
  targetZone: 'face' | 'body';
  severity: number;
  symptoms: string[];
  whatHappened: string;
  durationLabel: string;
  note: string;
  clinicalPayload: Record<string, unknown>;
  createdAt: string;
}

export interface AvencaMedication {
  id: string;
  userId: string;
  name: string;
  category: string;
  photosensitiveAlert: boolean;
  barrierImpact: string;
  active: boolean;
  createdAt: string;
}

export interface AvencaVitalityLog {
  id: string;
  userId: string;
  actionType:
    | 'morning_routine'
    | 'night_routine'
    | 'unassisted_checkin'
    | 'spf_boost'
    | 'full_day_bonus'
    | 'daily_mission'
    | 'daily_pulse';
  points: number;
  loggedDate: string;
  habitEventId: string | null;
  createdAt: string;
}

export interface AvencaContextEntry {
  id: string;
  userId: string;
  rawText: string;
  stressLevel: number;
  extractedTags: string[];
  biologicalInsight: string;
  metrics: Record<string, unknown>;
  pulsePayload: Record<string, unknown>;
  createdAt: string;
}

export type AssessmentKind =
  | 'master_anamnesis'
  | 'weekly'
  | 'cycle_14d'
  | 'cycle_28d'
  | 'monthly_dossier';

export interface GuardianAssessmentReport {
  diagnosticoBarreira: string;
  planoAcao7Dias: string[];
  alertasQuimicos: string[];
  aiUsed?: boolean;
}

export interface AvencaAssessment {
  id: string;
  userId: string;
  kind: AssessmentKind;
  title: string;
  summary: string;
  metrics: Record<string, unknown>;
  guardianReport: GuardianAssessmentReport;
  acceptedCultivationPact: boolean;
  submittedAt: string;
  createdAt: string;
}

export interface AvencaDailyMission {
  id: string;
  userId: string;
  missionKey: string;
  title: string;
  points: number;
  icon: 'sun' | 'droplets' | 'moon';
  completed: boolean;
  missionDate: string;
  completedAt: string | null;
  createdAt: string;
}

export interface AvencaSharedConnection {
  id: string;
  userId: string;
  friendUserId: string | null;
  friendName: string;
  friendSkinType: SkinType;
  notes: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: string;
}

export interface AvencaSolarInfo {
  guardian: 'Araci' | 'Jaci';
  shift: import('../sprint4/avenca').AvencaShift;
  isDaytime: boolean;
  sunriseHhmm: string;
  sunsetHhmm: string;
  nextTransitionType: 'sunrise' | 'sunset';
  nextTransitionHhmm: string;
  nextTransitionLabel: string;
  source: 'solar' | 'fallback';
  city: string;
}

export interface AvencaOverviewFullResponse {
  ok: true;
  logicalToday: string;
  currentShift: import('../sprint4/avenca').AvencaShift;
  solar?: AvencaSolarInfo;
  todayWeekday: number;
  profile: AvencaProfileState;
  products: AvencaProductFull[];
  steps: import('../sprint4/types').D1AvencaStep[];
  logs: import('../sprint4/types').D1AvencaLog[];
  todayLogs: {
    manha: import('../sprint4/types').D1AvencaLog | null;
    noite: import('../sprint4/types').D1AvencaLog | null;
  };
  playlists: AvencaPlaylist[];
  activeSosCrisis: AvencaSosCrisis | null;
  medications: AvencaMedication[];
  vitalityLogs: AvencaVitalityLog[];
  contextEntries: AvencaContextEntry[];
  assessments?: AvencaAssessment[];
  dailyMissions?: AvencaDailyMission[];
}
