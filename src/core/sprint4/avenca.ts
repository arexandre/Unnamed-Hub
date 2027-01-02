import { addLogicalDays } from '../time';

export type AvencaShift = 'manha' | 'noite';

export type AvencaProductCategory =
  | 'limpeza'
  | 'tonico'
  | 'serum'
  | 'acido'
  | 'hidratante'
  | 'protetor'
  | 'labial'
  | 'tratamento'
  | 'outro';

export type D1AvencaBottleStyle = 'pump' | 'dropper' | 'tube' | 'jar' | 'spray';
export type AvencaBottleShapeOverride = 'stick' | 'other';
export type AvencaBottleStyle = D1AvencaBottleStyle | AvencaBottleShapeOverride;
export type AvencaBottleTone = 'cobalt' | 'green' | 'red' | 'amber' | 'cream' | 'ink';
export type AvencaProductStatus = 'active' | 'low' | 'archived';

export const AVENCA_SHAPE_OVERRIDES_SETTING_KEY = 'avenca.product_shape_overrides';

const VALID_D1_BOTTLE_STYLES = new Set<D1AvencaBottleStyle>([
  'pump',
  'dropper',
  'tube',
  'jar',
  'spray',
]);

export function isOverrideBottleStyle(
  style: AvencaBottleStyle
): style is AvencaBottleShapeOverride {
  return style === 'stick' || style === 'other';
}

export function toD1BottleStyle(style: AvencaBottleStyle): D1AvencaBottleStyle {
  if (style === 'stick') return 'tube';
  if (style === 'other') return 'jar';
  return VALID_D1_BOTTLE_STYLES.has(style) ? style : 'dropper';
}

export function sanitizeBottleShapeOverrides(
  raw: unknown
): Record<string, AvencaBottleShapeOverride> {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out: Record<string, AvencaBottleShapeOverride> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = k.trim();
    if (!key) continue;
    if (v === 'stick' || v === 'other') {
      out[key] = v;
    }
  }
  return out;
}

export function resolveEffectiveBottleStyle(
  dbStyle: AvencaBottleStyle,
  productId: string,
  overrides: Record<string, AvencaBottleShapeOverride>
): AvencaBottleStyle {
  const override = overrides[productId];
  if (override === 'stick' || override === 'other') return override;
  return dbStyle;
}

export const AVENCA_CATEGORIES: readonly { key: AvencaProductCategory; label: string }[] = [
  { key: 'limpeza', label: 'Limpeza' },
  { key: 'tonico', label: 'Tônico' },
  { key: 'serum', label: 'Sérum' },
  { key: 'acido', label: 'Ácido' },
  { key: 'hidratante', label: 'Hidratante' },
  { key: 'protetor', label: 'Protetor' },
  { key: 'labial', label: 'Labial' },
  { key: 'tratamento', label: 'Tratamento' },
  { key: 'outro', label: 'Outro' },
];

export const AVENCA_BOTTLE_STYLES: readonly { key: AvencaBottleStyle; label: string }[] = [
  { key: 'pump', label: 'Pump' },
  { key: 'dropper', label: 'Conta-gotas' },
  { key: 'tube', label: 'Bisnaga' },
  { key: 'jar', label: 'Pote' },
  { key: 'spray', label: 'Spray' },
  { key: 'stick', label: 'Bastão' },
  { key: 'other', label: 'Outros' },
];

export const AVENCA_BOTTLE_TONES: readonly { key: AvencaBottleTone; label: string }[] = [
  { key: 'cobalt', label: 'Cobalto' },
  { key: 'green', label: 'Musgo' },
  { key: 'red', label: 'Cereja' },
  { key: 'amber', label: 'Ocre' },
  { key: 'cream', label: 'Creme' },
  { key: 'ink', label: 'Carvão' },
];

export const AVENCA_WEEKDAYS: readonly { index: number; short: string; label: string }[] = [
  { index: 0, short: 'D', label: 'Dom' },
  { index: 1, short: 'S', label: 'Seg' },
  { index: 2, short: 'T', label: 'Ter' },
  { index: 3, short: 'Q', label: 'Qua' },
  { index: 4, short: 'Q', label: 'Qui' },
  { index: 5, short: 'S', label: 'Sex' },
  { index: 6, short: 'S', label: 'Sáb' },
];

export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export function getAvencaCategoryLabel(category: AvencaProductCategory): string {
  return AVENCA_CATEGORIES.find((c) => c.key === category)?.label ?? category;
}

export function detectAvencaShift(now: Date = new Date(), hourOverride?: number): AvencaShift {
  if (hourOverride !== undefined) {
    return hourOverride >= 17 ? 'noite' : 'manha';
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    hour12: false,
  });
  const hourStr = formatter.formatToParts(now).find((p) => p.type === 'hour')?.value ?? '12';
  const parsed = Number(hourStr);
  const hour = Number.isFinite(parsed) ? (parsed === 24 ? 0 : parsed) : 12;
  return hour >= 17 ? 'noite' : 'manha';
}

export function getLogicalWeekday(businessDate: string): number {
  const [y, m, d] = businessDate.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function parseDaysOfWeek(raw: string | number[] | null | undefined): number[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [...ALL_WEEKDAYS];
    }
  }
  if (!Array.isArray(list)) return [...ALL_WEEKDAYS];
  const valid = Array.from(
    new Set(
      list
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [...ALL_WEEKDAYS];
}

export function formatDaysOfWeekShort(days: number[]): string {
  if (days.length >= 7) return 'Todos os dias';
  return days.map((d) => AVENCA_WEEKDAYS[d]?.label ?? '').filter(Boolean).join(', ');
}

export function filterAvencaStepsForShiftAndDay<
  T extends { shift: AvencaShift; isActive: boolean; daysOfWeek: number[]; stepOrder: number }
>(steps: T[], shift: AvencaShift, dayOfWeek: number): T[] {
  return steps
    .filter((s) => s.isActive && s.shift === shift && s.daysOfWeek.includes(dayOfWeek))
    .sort((a, b) => a.stepOrder - b.stepOrder);
}

export function getProductExpiryStatus(
  expiresAt: string | null | undefined,
  today: string
): { status: 'none' | 'expired' | 'expiring_soon' | 'ok'; daysRemaining: number | null } {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    return { status: 'none', daysRemaining: null };
  }
  const [ty, tm, td] = today.split('-').map(Number);
  const [ey, em, ed] = expiresAt.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const expMs = Date.UTC(ey, em - 1, ed);
  const daysRemaining = Math.round((expMs - todayMs) / 86400000);
  if (daysRemaining < 0) return { status: 'expired', daysRemaining };
  if (daysRemaining <= 30) return { status: 'expiring_soon', daysRemaining };
  return { status: 'ok', daysRemaining };
}

export interface AvencaAdherenceDay {
  date: string;
  manhaDone: boolean;
  noiteDone: boolean;
}

export function buildAvencaAdherenceGrid(
  logs: { businessDate: string; shift: AvencaShift; deletedAt?: string | null }[],
  today: string,
  days: 14 | 30
): AvencaAdherenceDay[] {
  const byDate = new Map<string, { manha: boolean; noite: boolean }>();
  for (const log of logs) {
    if (log.deletedAt) continue;
    const entry = byDate.get(log.businessDate) ?? { manha: false, noite: false };
    if (log.shift === 'manha') entry.manha = true;
    if (log.shift === 'noite') entry.noite = true;
    byDate.set(log.businessDate, entry);
  }

  const out: AvencaAdherenceDay[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = addLogicalDays(today, -i);
    const entry = byDate.get(date);
    out.push({
      date,
      manhaDone: Boolean(entry?.manha),
      noiteDone: Boolean(entry?.noite),
    });
  }
  return out;
}
