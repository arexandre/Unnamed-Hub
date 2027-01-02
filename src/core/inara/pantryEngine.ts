import { addIsoDays } from '../calendar/recurrence';

export type PantryLocation = 'armario' | 'geladeira' | 'freezer' | 'limpeza' | 'outro';
export type PantryStatus = 'expired' | 'expiring_soon' | 'low_stock' | 'ok';

export interface PantryItemInput {
  id: string;
  name: string;
  category: string;
  location: PantryLocation;
  quantity: number;
  unit: string;
  minQuantity: number;
  expiresAt: string | null;
  openedAt: string | null;
  openShelfLifeDays: number | null;
  notes?: string;
}

export interface EvaluatedPantryItem extends PantryItemInput {
  effectiveExpiryDate: string | null;
  daysUntilExpiry: number | null;
  isOpened: boolean;
  status: PantryStatus;
}

const STATUS_PRIORITY: Record<PantryStatus, number> = {
  expired: 0,
  expiring_soon: 1,
  low_stock: 2,
  ok: 3,
};

function diffIsoDays(targetIso: string, baseIso: string): number {
  const t = Date.parse(`${targetIso}T00:00:00.000Z`);
  const b = Date.parse(`${baseIso}T00:00:00.000Z`);
  if (!Number.isFinite(t) || !Number.isFinite(b)) return 0;
  return Math.round((t - b) / 86_400_000);
}

export function normalizePantryName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluatePantryItem(
  item: PantryItemInput,
  todayIso: string
): EvaluatedPantryItem {
  const isOpened = Boolean(item.openedAt);
  let openedExpiry: string | null = null;
  if (item.openedAt && item.openShelfLifeDays !== null && item.openShelfLifeDays > 0) {
    openedExpiry = addIsoDays(item.openedAt, Math.round(item.openShelfLifeDays));
  }

  let effectiveExpiryDate: string | null = item.expiresAt || null;
  if (openedExpiry && (!effectiveExpiryDate || openedExpiry < effectiveExpiryDate)) {
    effectiveExpiryDate = openedExpiry;
  }

  const daysUntilExpiry = effectiveExpiryDate
    ? diffIsoDays(effectiveExpiryDate, todayIso)
    : null;

  const soonThreshold = isOpened || item.location === 'geladeira' ? 3 : 7;

  let status: PantryStatus = 'ok';
  if (daysUntilExpiry !== null && daysUntilExpiry < 0) {
    status = 'expired';
  } else if (daysUntilExpiry !== null && daysUntilExpiry <= soonThreshold) {
    status = 'expiring_soon';
  } else if (item.quantity <= item.minQuantity) {
    status = 'low_stock';
  }

  return {
    ...item,
    effectiveExpiryDate,
    daysUntilExpiry,
    isOpened,
    status,
  };
}

export function sortEvaluatedPantryItems(
  items: readonly EvaluatedPantryItem[]
): EvaluatedPantryItem[] {
  return [...items].sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;

    if (a.daysUntilExpiry !== null && b.daysUntilExpiry !== null) {
      if (a.daysUntilExpiry !== b.daysUntilExpiry) {
        return a.daysUntilExpiry - b.daysUntilExpiry;
      }
    } else if (a.daysUntilExpiry !== null) {
      return -1;
    } else if (b.daysUntilExpiry !== null) {
      return 1;
    }

    return a.name.localeCompare(b.name, 'pt-BR');
  });
}
