import { addLogicalDays } from '../time';
import {
  extractCanonicalActivesFromText,
  findActiveIngredient,
  type ActiveIngredientId,
} from './activesCompendium';
import type {
  AvencaBottleStyle,
  AvencaBottleTone,
  AvencaPlaylist,
  AvencaProductCategory,
  AvencaProductFull,
  AvencaShift,
  AvencaSosCrisis,
  D1AvencaStep,
  EventPrepState,
  FaceZonesMap,
  PaoMonths,
  PlantStage,
  UsagePeriod,
} from './types';

export const VITALITY_POINTS = {
  morning_routine: 30,
  night_routine: 40,
  unassisted_checkin: 12,
  spf_boost: 15,
  full_day_bonus: 15,
  daily_mission: 10,
  daily_pulse: 10,
} as const;

export const SPF_MAX_DAILY = 3;

export interface GuardianPersona {
  id: 'araci' | 'jaci';
  name: 'Araci' | 'Jaci';
  shift: AvencaShift;
  title: string;
  focus: string;
  greeting: string;
}

export function getGuardianPersona(
  now: Date = new Date(),
  hourOverride?: number
): GuardianPersona {
  let hour: number;
  if (typeof hourOverride === 'number' && Number.isFinite(hourOverride)) {
    hour = ((Math.floor(hourOverride) % 24) + 24) % 24;
  } else {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false,
    });
    const hourStr = formatter.formatToParts(now).find((p) => p.type === 'hour')?.value ?? '12';
    const parsed = Number(hourStr);
    hour = Number.isFinite(parsed) ? (parsed === 24 ? 0 : parsed) : 12;
  }

  if (hour >= 5 && hour <= 17) {
    return {
      id: 'araci',
      name: 'Araci',
      shift: 'manha',
      title: 'Guardiã da Manhã · Fotoproteção & Antioxidantes',
      focus: 'Escudo solar, controle oxidativo e conforto diurno.',
      greeting: 'Araci acompanha sua barreira sob a luz do dia.',
    };
  }

  return {
    id: 'jaci',
    name: 'Jaci',
    shift: 'noite',
    title: 'Guardiã da Noite · Renovação & Reparo',
    focus: 'Turnover celular seguro, selagem lipídica e descanso da barreira.',
    greeting: 'Jaci conduz a reconstrução noturna sem excessos.',
  };
}

export interface SolarGuardianResolution {
  guardian: 'Araci' | 'Jaci';
  persona: GuardianPersona;
  shift: AvencaShift;
  isDaytime: boolean;
  sunriseHhmm: string;
  sunsetHhmm: string;
  nextTransitionType: 'sunrise' | 'sunset';
  nextTransitionHhmm: string;
  nextTransitionLabel: string;
  source: 'solar' | 'fallback';
}

const FALLBACK_SUNRISE_MINUTES = 6 * 60;
const FALLBACK_SUNSET_MINUTES = 18 * 60;

function formatMinutesHhmm(totalMinutes: number): string {
  const safe = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function extractSpMinutes(input: Date | string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Plain HH:MM
    const hhmmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (hhmmMatch) {
      const h = Number(hhmmMatch[1]);
      const m = Number(hhmmMatch[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
      return null;
    }

    // Naive local ISO string (no Z or numeric offset) treated directly as America/Sao_Paulo
    const naiveIsoMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}[T\s](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
    if (naiveIsoMatch) {
      const h = Number(naiveIsoMatch[1]);
      const m = Number(naiveIsoMatch[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
      return null;
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    input = parsed;
  }

  if (!(input instanceof Date) || Number.isNaN(input.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(input);
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const minStr = parts.find((p) => p.type === 'minute')?.value ?? '0';
  const rawHour = Number(hourStr);
  const rawMin = Number(minStr);
  const hour = Number.isFinite(rawHour) ? (rawHour === 24 ? 0 : rawHour) : 12;
  const minute = Number.isFinite(rawMin) ? rawMin : 0;
  return hour * 60 + minute;
}

export function resolveSolarGuardian(
  nowSp: Date | string = new Date(),
  sunriseIso?: string | null,
  sunsetIso?: string | null
): SolarGuardianResolution {
  const nowMin = extractSpMinutes(nowSp) ?? 12 * 60;
  const parsedSunrise = extractSpMinutes(sunriseIso);
  const parsedSunset = extractSpMinutes(sunsetIso);

  const hasValidSolar =
    parsedSunrise !== null && parsedSunset !== null && parsedSunrise < parsedSunset;
  const sunriseMin = hasValidSolar ? parsedSunrise : FALLBACK_SUNRISE_MINUTES;
  const sunsetMin = hasValidSolar ? parsedSunset : FALLBACK_SUNSET_MINUTES;
  const sunriseHhmm = formatMinutesHhmm(sunriseMin);
  const sunsetHhmm = formatMinutesHhmm(sunsetMin);

  const nowDate = nowSp instanceof Date && !Number.isNaN(nowSp.getTime()) ? nowSp : new Date();
  const isDaytime = nowMin >= sunriseMin && nowMin < sunsetMin;

  if (isDaytime) {
    return {
      guardian: 'Araci',
      persona: getGuardianPersona(nowDate, 9),
      shift: 'manha',
      isDaytime: true,
      sunriseHhmm,
      sunsetHhmm,
      nextTransitionType: 'sunset',
      nextTransitionHhmm: sunsetHhmm,
      nextTransitionLabel: `Pôr do sol às ${sunsetHhmm}`,
      source: hasValidSolar ? 'solar' : 'fallback',
    };
  }

  return {
    guardian: 'Jaci',
    persona: getGuardianPersona(nowDate, 21),
    shift: 'noite',
    isDaytime: false,
    sunriseHhmm,
    sunsetHhmm,
    nextTransitionType: 'sunrise',
    nextTransitionHhmm: sunriseHhmm,
    nextTransitionLabel: `Nascer do sol às ${sunriseHhmm}`,
    source: hasValidSolar ? 'solar' : 'fallback',
  };
}

export const PLANT_STAGE_META: Record<
  PlantStage,
  { label: string; rangeLabel: string; description: string }
> = {
  seed: {
    label: 'Semente Desperta',
    rangeLabel: '0–1 dia',
    description: 'Primeiros cuidados firmando a raiz do hábito no lavabo.',
  },
  sprout: {
    label: 'Broto Vivo',
    rangeLabel: '2–5 dias',
    description: 'Frondes abrindo com ritmo regular entre manhã e noite.',
  },
  growing: {
    label: 'Avenca em Crescimento',
    rangeLabel: '6–11 dias',
    description: 'Barreira estável e cadência contínua de hidratação e FPS.',
  },
  radiant: {
    label: 'Avenca Radiante',
    rangeLabel: '12+ dias',
    description: 'Plena vitalidade botânica com ciclos de ativos equilibrados.',
  },
  thirsty: {
    label: 'Com Sede',
    rangeLabel: 'Pausa / Quebra',
    description: 'Pedindo rega leve: um check-in ou rotina guiada já restaura o viço.',
  },
};

export function getPlantStage(growthDays: number, thirsty: boolean): PlantStage {
  if (thirsty) return 'thirsty';
  if (growthDays >= 12) return 'radiant';
  if (growthDays >= 6) return 'growing';
  if (growthDays >= 2) return 'sprout';
  return 'seed';
}

const STRONG_OR_EXFOLIATING_ACTIVES = new Set<ActiveIngredientId>([
  'retinol',
  'acido_glicolico',
  'acido_salicilico',
  'acido_mandelico',
  'acido_latico',
  'benzoila',
  'vitamina_c',
  'acido_azelaico',
]);

const BARRIER_REPAIR_ACTIVES = new Set<ActiveIngredientId>([
  'ceramidas',
  'pantenol',
  'centella_asiatica',
]);

function resolveProductActiveIds(product: Pick<AvencaProductFull, 'keyActives' | 'activeIngredient' | 'name'>): ActiveIngredientId[] {
  const seen = new Set<ActiveIngredientId>();
  const tokens = [
    ...(product.keyActives ?? []),
    product.activeIngredient ?? '',
    product.name ?? '',
  ];
  for (const raw of tokens) {
    if (!raw) continue;
    const direct = findActiveIngredient(raw);
    if (direct) seen.add(direct.id);
    for (const item of extractCanonicalActivesFromText(raw)) {
      seen.add(item.id);
    }
  }
  return [...seen];
}

export function isPostShaveLockActive(
  faceZones: Partial<FaceZonesMap> | null | undefined,
  shavedAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!faceZones) return false;
  if (faceZones.chin_jaw === 'folliculitis') return true;
  if (faceZones.chin_jaw === 'shaved') {
    if (!shavedAt) return false;
    const shavedMs = Date.parse(shavedAt);
    if (!Number.isFinite(shavedMs)) return false;
    const elapsedMs = now.getTime() - shavedMs;
    return elapsedMs >= 0 && elapsedMs < 24 * 60 * 60 * 1000;
  }
  return false;
}

export function isStrongOrAcidProduct(product: AvencaProductFull): boolean {
  if (product.intensityLevel >= 2) {
    if (product.intensityLevel === 3 || product.category === 'acido') return true;
    const actives = resolveProductActiveIds(product);
    return actives.some((id) => STRONG_OR_EXFOLIATING_ACTIVES.has(id));
  }
  return false;
}

export function isBarrierRepairProduct(product: AvencaProductFull): boolean {
  const actives = resolveProductActiveIds(product);
  if (actives.some((id) => BARRIER_REPAIR_ACTIVES.has(id))) return true;
  return product.category === 'hidratante' && product.intensityLevel === 1;
}

export function getPhysiologicalSortRank(category: AvencaProductCategory): number {
  switch (category) {
    case 'limpeza':
      return 0;
    case 'tonico':
    case 'serum':
    case 'acido':
    case 'tratamento':
    case 'outro':
      return 1;
    case 'hidratante':
    case 'labial':
      return 2;
    case 'protetor':
      return 3;
    default:
      return 1;
  }
}

export interface ClinicalGuardEvaluation {
  active: boolean;
  mode: 'none' | 'sos' | 'event_prep';
  reason: string | null;
  suspendedProducts: AvencaProductFull[];
  keptProducts: AvencaProductFull[];
  injectedBackup: AvencaProductFull | null;
}

function diffDaysBetweenLogicalDates(fromDate: string, toDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return null;
  }
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function getClinicalGuard(input: {
  sessionProducts: AvencaProductFull[];
  allProducts: AvencaProductFull[];
  sosCrisis?: AvencaSosCrisis | null;
  eventPrep?: EventPrepState | null;
  today: string;
}): ClinicalGuardEvaluation {
  const sosActive = Boolean(input.sosCrisis?.isActive);
  let eventGuardActive = false;
  let eventDaysLeft: number | null = null;

  if (!sosActive && input.eventPrep?.active && input.eventPrep.eventDate) {
    eventDaysLeft = diffDaysBetweenLogicalDates(input.today, input.eventPrep.eventDate);
    if (eventDaysLeft !== null && eventDaysLeft >= 0 && eventDaysLeft <= 5) {
      eventGuardActive = true;
    }
  }

  if (!sosActive && !eventGuardActive) {
    return {
      active: false,
      mode: 'none',
      reason: null,
      suspendedProducts: [],
      keptProducts: [...input.sessionProducts],
      injectedBackup: null,
    };
  }

  const keptProducts: AvencaProductFull[] = [];
  const suspendedProducts: AvencaProductFull[] = [];

  for (const product of input.sessionProducts) {
    const actives = resolveProductActiveIds(product);
    const hasExfoliatingOrStrong =
      product.category === 'acido' ||
      actives.some((id) => STRONG_OR_EXFOLIATING_ACTIVES.has(id));

    const shouldSuspend = sosActive
      ? product.intensityLevel === 3 || (product.intensityLevel === 2 && hasExfoliatingOrStrong)
      : product.intensityLevel === 3;

    if (shouldSuspend) {
      suspendedProducts.push(product);
    } else {
      keptProducts.push(product);
    }
  }

  let injectedBackup: AvencaProductFull | null = null;
  if (suspendedProducts.length > 0) {
    const hasRepairer = keptProducts.some((p) => isBarrierRepairProduct(p));
    if (!hasRepairer) {
      const keptIds = new Set(keptProducts.map((p) => p.id));
      const candidates = input.allProducts
        .filter(
          (p) =>
            p.status !== 'archived' &&
            !p.quarantined &&
            !keptIds.has(p.id) &&
            p.bodyZone !== 'body' &&
            p.intensityLevel === 1
        )
        .sort((a, b) => {
          const aBarrier = isBarrierRepairProduct(a) ? 0 : 1;
          const bBarrier = isBarrierRepairProduct(b) ? 0 : 1;
          if (aBarrier !== bBarrier) return aBarrier - bBarrier;
          const aHid = a.category === 'hidratante' ? 0 : 1;
          const bHid = b.category === 'hidratante' ? 0 : 1;
          return aHid - bHid;
        });

      injectedBackup = candidates[0] ?? null;
      if (injectedBackup) {
        keptProducts.push(injectedBackup);
      }
    }
  }

  const reason = sosActive
    ? `Modo SOS ativo (${input.sosCrisis?.reason || 'Barreira sensibilizada'}): ativos Nível 3 e esfoliantes/ácidos foram suspensos.`
    : `Blindagem Pré-Evento (${input.eventPrep?.eventTitle || 'Evento'} em ${eventDaysLeft}d): ativos Nível 3 pausados para evitar descamação.`;

  return {
    active: true,
    mode: sosActive ? 'sos' : 'event_prep',
    reason,
    suspendedProducts,
    keptProducts,
    injectedBackup,
  };
}

export interface RoutineSessionItem {
  product: AvencaProductFull;
  stepOrder: number;
  waitTimeSeconds: number;
  instruction: string;
  isInjectedBackup: boolean;
  zonalLockWarning: string | null;
  isCleanser: boolean;
}

export interface BuiltRoutineSession {
  shift: AvencaShift;
  persona: GuardianPersona;
  source: 'playlist' | 'today_queue' | 'routine_steps' | 'bench_in_routine';
  sourceLabel: string;
  items: RoutineSessionItem[];
  guard: ClinicalGuardEvaluation;
  postShaveLockActive: boolean;
}

export function deriveBottleToneFromHex(hex: string | null | undefined): AvencaBottleTone {
  if (!hex) return 'cobalt';
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 'cobalt';

  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;

  if (r >= 215 && g >= 210 && b >= 195) return 'cream';
  if (diff < 28 && max < 95) return 'ink';

  if (g >= r && g >= b) return 'green';
  if (r >= g && r >= b) {
    // Amber / ochre range vs red / berry / terracotta / rose
    if (g >= 115 && b <= 95 && r - g <= 95) return 'amber';
    return 'red';
  }
  return 'cobalt';
}

export function productAppliesToShift(
  usagePeriod: readonly UsagePeriod[] | null | undefined,
  shift: AvencaShift
): boolean {
  const list = usagePeriod ?? [];
  if (list.length === 0) return false;
  if (list.includes('occasional') && list.length === 1) return false;
  if (list.includes('daily')) return true;
  return shift === 'manha'
    ? list.includes('day') || list.includes('morning')
    : list.includes('night');
}

export function buildRoutineForSession(input: {
  shift: AvencaShift;
  products: AvencaProductFull[];
  activePlaylist?: AvencaPlaylist | null;
  todayCustomProductIds?: string[];
  routineSteps?: D1AvencaStep[];
  todayWeekday: number;
  sosCrisis?: AvencaSosCrisis | null;
  eventPrep?: EventPrepState | null;
  faceZones?: Partial<FaceZonesMap> | null;
  shavedAt?: string | null;
  today: string;
  now?: Date;
}): BuiltRoutineSession {
  const now = input.now ?? new Date();
  const persona = getGuardianPersona(now, input.shift === 'manha' ? 9 : 21);
  const eligible = input.products.filter(
    (p) => p.status !== 'archived' && !p.quarantined
  );
  const byId = new Map(eligible.map((p) => [p.id, p]));

  let source: BuiltRoutineSession['source'] = 'bench_in_routine';
  let sourceLabel = 'Bancada em uso';
  let selected: AvencaProductFull[] = [];
  const stepMetaByProductId = new Map<
    string,
    { waitTimeSeconds: number; instruction: string }
  >();

  if (input.activePlaylist && input.activePlaylist.productIds.length > 0) {
    source = 'playlist';
    sourceLabel = input.activePlaylist.name;
    for (const pid of input.activePlaylist.productIds) {
      const p = byId.get(pid);
      if (p) selected.push(p);
    }
  } else if (input.todayCustomProductIds && input.todayCustomProductIds.length > 0) {
    source = 'today_queue';
    sourceLabel = 'Fila + Hoje';
    for (const pid of input.todayCustomProductIds) {
      const p = byId.get(pid);
      if (p) selected.push(p);
    }
  } else if (input.routineSteps && input.routineSteps.length > 0) {
    const shiftSteps = input.routineSteps
      .filter(
        (s) =>
          s.isActive &&
          s.shift === input.shift &&
          s.daysOfWeek.includes(input.todayWeekday)
      )
      .sort((a, b) => a.stepOrder - b.stepOrder);
    if (shiftSteps.length > 0) {
      source = 'routine_steps';
      sourceLabel = input.shift === 'manha' ? 'Turno Manhã' : 'Turno Noite';
      for (const st of shiftSteps) {
        const p = byId.get(st.productId);
        if (p && !selected.some((x) => x.id === p.id)) {
          selected.push(p);
          stepMetaByProductId.set(p.id, {
            waitTimeSeconds: st.waitSeconds,
            instruction: st.instruction,
          });
        }
      }
    }
  }

  if (selected.length === 0) {
    source = 'bench_in_routine';
    sourceLabel = input.shift === 'manha' ? 'Rotina Diurna (Bancada)' : 'Rotina Noturna (Bancada)';
    selected = eligible.filter(
      (p) => p.inRoutine && productAppliesToShift(p.usagePeriod, input.shift)
    );
  }

  const guard = getClinicalGuard({
    sessionProducts: selected,
    allProducts: eligible,
    sosCrisis: input.sosCrisis,
    eventPrep: input.eventPrep,
    today: input.today,
  });

  const orderedProducts = [...guard.keptProducts].sort((a, b) => {
    const rankDiff = getPhysiologicalSortRank(a.category) - getPhysiologicalSortRank(b.category);
    if (rankDiff !== 0) return rankDiff;
    return 0;
  });

  const postShaveActive = isPostShaveLockActive(input.faceZones, input.shavedAt, now);

  const items: RoutineSessionItem[] = orderedProducts.map((product, index) => {
    const stepMeta = stepMetaByProductId.get(product.id);
    const waitTimeSeconds =
      stepMeta && stepMeta.waitTimeSeconds > 0
        ? stepMeta.waitTimeSeconds
        : product.waitTimeSeconds;
    const isCleanser = product.category === 'limpeza';
    const zonalLockWarning =
      postShaveActive && isStrongOrAcidProduct(product)
        ? 'Poupar o queixo/mandíbula — aplicar apenas em testa e bochechas.'
        : null;

    return {
      product,
      stepOrder: index,
      waitTimeSeconds,
      instruction: stepMeta?.instruction || product.notes || '',
      isInjectedBackup: guard.injectedBackup?.id === product.id,
      zonalLockWarning,
      isCleanser,
    };
  });

  return {
    shift: input.shift,
    persona,
    source,
    sourceLabel,
    items,
    guard,
    postShaveLockActive: postShaveActive,
  };
}

function addMonthsToDate(isoDate: string, months: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTarget);
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export interface ProductPaoStatus {
  status: 'none' | 'ok' | 'expiring_soon' | 'expired';
  expiresAt: string | null;
  daysRemaining: number | null;
  daysSinceOpened: number | null;
  oxidationAlert: boolean;
  oxidationReason: string | null;
}

export function getProductPaoStatus(
  openedAt: string | null | undefined,
  paoMonths: PaoMonths | number = 12,
  actives: readonly string[] = [],
  today: string = new Date().toISOString().slice(0, 10)
): ProductPaoStatus {
  if (!openedAt || !/^\d{4}-\d{2}-\d{2}$/.test(openedAt)) {
    return {
      status: 'none',
      expiresAt: null,
      daysRemaining: null,
      daysSinceOpened: null,
      oxidationAlert: false,
      oxidationReason: null,
    };
  }

  const normalizedPao = paoMonths === 3 || paoMonths === 6 ? paoMonths : 12;
  const expiresAt = addMonthsToDate(openedAt, normalizedPao);
  const daysRemaining = expiresAt ? diffDaysBetweenLogicalDates(today, expiresAt) : null;
  const daysSinceOpened = diffDaysBetweenLogicalDates(openedAt, today);

  let status: ProductPaoStatus['status'] = 'ok';
  if (daysRemaining !== null) {
    if (daysRemaining < 0) status = 'expired';
    else if (daysRemaining <= 25) status = 'expiring_soon';
  }

  const canonicalActives = new Set<ActiveIngredientId>();
  for (const token of actives) {
    const found = findActiveIngredient(token);
    if (found) canonicalActives.add(found.id);
    for (const ex of extractCanonicalActivesFromText(token)) {
      canonicalActives.add(ex.id);
    }
  }

  const hasVitC = canonicalActives.has('vitamina_c');
  const hasRetinol = canonicalActives.has('retinol');
  let oxidationAlert = false;
  let oxidationReason: string | null = null;

  if (hasVitC && (status === 'expired' || status === 'expiring_soon' || (daysSinceOpened ?? 0) >= 60)) {
    oxidationAlert = true;
    oxidationReason =
      'Vitamina C oxida rapidamente após aberto (observe se escureceu para âmbar/marrom).';
  } else if (hasRetinol && (status === 'expired' || status === 'expiring_soon' || (daysSinceOpened ?? 0) >= 75)) {
    oxidationAlert = true;
    oxidationReason =
      'Retinol perde potência com exposição ao ar e luz; verifique cor e odor.';
  }

  return {
    status,
    expiresAt,
    daysRemaining,
    daysSinceOpened,
    oxidationAlert,
    oxidationReason,
  };
}

export function computeBottleFillRatio(
  volume: string | null | undefined,
  variant: AvencaBottleStyle,
  usageCount: number
): number {
  const match = (volume ?? '30ml').match(/(\d+(?:[.,]\d+)?)/);
  const rawNum = match ? Number(match[1].replace(',', '.')) : 30;
  const numericVolume = Number.isFinite(rawNum) && rawNum > 0 ? rawNum : 30;

  const consumptionPerUse =
    variant === 'dropper'
      ? 0.5
      : variant === 'stick'
      ? 0.7
      : variant === 'spray'
      ? 0.8
      : variant === 'pump' || variant === 'other'
      ? 1.0
      : variant === 'jar'
      ? 1.2
      : 1.5; // tube

  const maxUses = Math.max(15, Math.min(220, Math.round(numericVolume / consumptionPerUse)));
  const safeUses = Math.max(0, Number.isFinite(usageCount) ? usageCount : 0);
  const ratio = 1 - safeUses / maxUses;
  return Math.max(0.08, Math.min(1, Number(ratio.toFixed(3))));
}

export function computeAssistedRoutineVitality(input: {
  shift: AvencaShift;
  today: string;
  lastCheckinDate: string | null;
  currentGrowthDays: number;
  currentStreakDays: number;
  alreadyDoneOtherShiftToday: boolean;
}): {
  actionType: 'morning_routine' | 'night_routine';
  basePoints: number;
  fullDayBonusPoints: number;
  totalPoints: number;
  nextGrowthDays: number;
  nextStreakDays: number;
  growthAdvanced: boolean;
} {
  const actionType = input.shift === 'manha' ? 'morning_routine' : 'night_routine';
  const basePoints =
    input.shift === 'manha' ? VITALITY_POINTS.morning_routine : VITALITY_POINTS.night_routine;
  const fullDayBonusPoints = input.alreadyDoneOtherShiftToday
    ? VITALITY_POINTS.full_day_bonus
    : 0;

  const isFirstTimeToday = input.lastCheckinDate !== input.today;
  const yesterday = addLogicalDays(input.today, -1);
  const isConsecutive =
    input.lastCheckinDate === yesterday || input.lastCheckinDate === input.today;

  const nextGrowthDays = isFirstTimeToday
    ? input.currentGrowthDays + 1
    : input.currentGrowthDays;
  const nextStreakDays = isFirstTimeToday
    ? isConsecutive
      ? input.currentStreakDays + 1
      : 1
    : input.currentStreakDays;

  return {
    actionType,
    basePoints,
    fullDayBonusPoints,
    totalPoints: basePoints + fullDayBonusPoints,
    nextGrowthDays,
    nextStreakDays,
    growthAdvanced: isFirstTimeToday,
  };
}
