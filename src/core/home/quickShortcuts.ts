import type { HubModuleKey } from '../modules/registry';
import type { ModuleId } from '../types';

export const HOME_QUICK_SHORTCUTS_SETTING_KEY = 'home.quick_shortcuts_json';
export const HOME_HIDE_CUTOFF_SETTING_KEY = 'home.hide_cutoff_notice';
export const HOME_HIDE_CUTOFF_CACHE_KEY = 'hub_hide_cutoff_notice_v1';

export type QuickShortcutKind = 'module_action' | 'custom_habit';

export type QuickShortcutModuleActionId =
  | 'creatine'
  | 'water_250'
  | 'reading_15'
  | 'avenca_quick'
  | 'inara_open'
  | 'financas_open'
  | 'calendar_open';

export type QuickShortcutIconKey =
  | 'pill'
  | 'droplets'
  | 'book'
  | 'leaf'
  | 'home'
  | 'wallet'
  | 'calendar'
  | 'dumbbell'
  | 'utensils'
  | 'sparkles'
  | 'heart'
  | 'sun'
  | 'zap'
  | 'check';

export interface HomeQuickShortcut {
  id: string;
  kind: QuickShortcutKind;
  title: string;
  subtitle?: string;
  iconKey: QuickShortcutIconKey;
  moduleKey: HubModuleKey;
  actionId?: QuickShortcutModuleActionId;
  points?: number;
}

export interface ModuleActionCatalogItem {
  actionId: QuickShortcutModuleActionId;
  label: string;
  defaultSubtitle: string;
  iconKey: QuickShortcutIconKey;
  moduleKey: HubModuleKey;
  requiresHousehold?: boolean;
}

export const QUICK_SHORTCUT_ICONS: readonly { key: QuickShortcutIconKey; label: string }[] = [
  { key: 'sparkles', label: 'Brilho' },
  { key: 'pill', label: 'Suplemento' },
  { key: 'droplets', label: 'Água' },
  { key: 'dumbbell', label: 'Treino' },
  { key: 'utensils', label: 'Refeição' },
  { key: 'book', label: 'Leitura' },
  { key: 'leaf', label: 'Cuidado' },
  { key: 'sun', label: 'Sol / Manhã' },
  { key: 'heart', label: 'Saúde' },
  { key: 'zap', label: 'Energia' },
  { key: 'home', label: 'Casa' },
  { key: 'wallet', label: 'Finanças' },
  { key: 'calendar', label: 'Agenda' },
  { key: 'check', label: 'Check' },
];

export const MODULE_ACTION_CATALOG: readonly ModuleActionCatalogItem[] = [
  {
    actionId: 'creatine',
    label: 'Creatina',
    defaultSubtitle: '1 toque · +1 pt',
    iconKey: 'pill',
    moduleKey: 'academia',
  },
  {
    actionId: 'water_250',
    label: '+250 ml água',
    defaultSubtitle: 'Hidratação rápida',
    iconKey: 'droplets',
    moduleKey: 'companero',
  },
  {
    actionId: 'reading_15',
    label: '+15 págs leitura',
    defaultSubtitle: 'Avançar livro ativo',
    iconKey: 'book',
    moduleKey: 'leitura',
  },
  {
    actionId: 'avenca_quick',
    label: 'Avenca · Lavabo',
    defaultSubtitle: 'Menu rápido · 1 toque',
    iconKey: 'leaf',
    moduleKey: 'avenca',
  },
  {
    actionId: 'inara_open',
    label: 'Inara · Casa',
    defaultSubtitle: 'Tarefas da casa',
    iconKey: 'home',
    moduleKey: 'inara',
    requiresHousehold: true,
  },
  {
    actionId: 'financas_open',
    label: 'Finanças',
    defaultSubtitle: 'Abrir lançamentos',
    iconKey: 'wallet',
    moduleKey: 'financas',
  },
  {
    actionId: 'calendar_open',
    label: 'Novo compromisso',
    defaultSubtitle: 'Abrir calendário',
    iconKey: 'calendar',
    moduleKey: 'calendario',
  },
];

export const DEFAULT_HOME_QUICK_SHORTCUTS: readonly HomeQuickShortcut[] = [
  {
    id: 'def_creatine',
    kind: 'module_action',
    actionId: 'creatine',
    title: 'Creatina',
    subtitle: '1 toque · +1 pt',
    iconKey: 'pill',
    moduleKey: 'academia',
    points: 1,
  },
  {
    id: 'def_water',
    kind: 'module_action',
    actionId: 'water_250',
    title: '+250 ml água',
    subtitle: 'Hidratação rápida',
    iconKey: 'droplets',
    moduleKey: 'companero',
    points: 1,
  },
  {
    id: 'def_reading',
    kind: 'module_action',
    actionId: 'reading_15',
    title: '+15 págs leitura',
    subtitle: 'Avançar livro ativo',
    iconKey: 'book',
    moduleKey: 'leitura',
    points: 1,
  },
  {
    id: 'def_avenca',
    kind: 'module_action',
    actionId: 'avenca_quick',
    title: 'Avenca · Lavabo',
    subtitle: 'Menu rápido · 1 toque',
    iconKey: 'leaf',
    moduleKey: 'avenca',
    points: 2,
  },
  {
    id: 'def_calendar',
    kind: 'module_action',
    actionId: 'calendar_open',
    title: 'Novo compromisso',
    subtitle: 'Abrir calendário',
    iconKey: 'calendar',
    moduleKey: 'calendario',
    points: 0,
  },
];

export const EVENT_CAPABLE_MODULES: readonly ModuleId[] = [
  'academia',
  'companero',
  'avenca',
  'leitura',
  'inara',
  'financas',
  'layers',
];

const VALID_ICON_SET = new Set<string>(QUICK_SHORTCUT_ICONS.map((i) => i.key));
const VALID_ACTION_SET = new Set<string>(MODULE_ACTION_CATALOG.map((a) => a.actionId));
const VALID_MODULE_SET = new Set<string>([
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'financas',
  'layers',
  'metas',
  'calendario',
]);
const EVENT_MODULE_SET = new Set<string>(EVENT_CAPABLE_MODULES);

export function toEventModuleId(key: HubModuleKey): ModuleId {
  if (EVENT_MODULE_SET.has(key)) {
    return key as ModuleId;
  }
  return 'companero';
}

export function cloneDefaultQuickShortcuts(): HomeQuickShortcut[] {
  return DEFAULT_HOME_QUICK_SHORTCUTS.map((s) => ({ ...s }));
}

function sanitizeShortcutEntry(raw: unknown, idx: number): HomeQuickShortcut | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 48) : '';
  if (!title) return null;

  const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
  const id = rawId || `sc_${idx + 1}`;

  const kind: QuickShortcutKind =
    obj.kind === 'module_action' || obj.kind === 'custom_habit'
      ? obj.kind
      : 'custom_habit';

  const subtitle =
    typeof obj.subtitle === 'string' && obj.subtitle.trim()
      ? obj.subtitle.trim().slice(0, 64)
      : undefined;

  const iconKey: QuickShortcutIconKey =
    typeof obj.iconKey === 'string' && VALID_ICON_SET.has(obj.iconKey)
      ? (obj.iconKey as QuickShortcutIconKey)
      : 'sparkles';

  const rawModule = typeof obj.moduleKey === 'string' ? obj.moduleKey.trim() : 'companero';
  let moduleKey: HubModuleKey = VALID_MODULE_SET.has(rawModule)
    ? (rawModule as HubModuleKey)
    : 'companero';

  if (kind === 'module_action') {
    const rawAction = typeof obj.actionId === 'string' ? obj.actionId.trim() : '';
    if (!VALID_ACTION_SET.has(rawAction)) return null;
    const actionMeta = MODULE_ACTION_CATALOG.find((a) => a.actionId === rawAction)!;
    return {
      id,
      kind: 'module_action',
      actionId: actionMeta.actionId,
      title,
      subtitle: subtitle ?? actionMeta.defaultSubtitle,
      iconKey: VALID_ICON_SET.has(String(obj.iconKey)) ? iconKey : actionMeta.iconKey,
      moduleKey: actionMeta.moduleKey,
      points:
        typeof obj.points === 'number' && Number.isFinite(obj.points)
          ? Math.max(0, Math.min(5, Math.round(obj.points)))
          : 1,
    };
  }

  // custom_habit must always map to an event-capable module for POST /api/events.
  if (!EVENT_MODULE_SET.has(moduleKey)) {
    moduleKey = 'companero';
  }

  const points =
    typeof obj.points === 'number' && Number.isFinite(obj.points)
      ? Math.max(0, Math.min(5, Math.round(obj.points)))
      : 1;

  return {
    id,
    kind: 'custom_habit',
    title,
    subtitle,
    iconKey,
    moduleKey,
    points,
  };
}

/**
 * Parses and sanitizes `home.quick_shortcuts_json`.
 * - `undefined` / `null` -> returns initial defaults.
 * - explicit empty array `[]` (or `"[]"`) -> preserved as `[]` so users can remove all defaults.
 */
export function parseAndSanitizeQuickShortcuts(raw: unknown): HomeQuickShortcut[] {
  if (raw === undefined || raw === null) {
    return cloneDefaultQuickShortcuts();
  }

  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return cloneDefaultQuickShortcuts();
    try {
      candidate = JSON.parse(trimmed);
    } catch {
      return cloneDefaultQuickShortcuts();
    }
  }

  if (!Array.isArray(candidate)) {
    return cloneDefaultQuickShortcuts();
  }

  if (candidate.length === 0) {
    return [];
  }

  const seenIds = new Set<string>();
  const out: HomeQuickShortcut[] = [];
  for (let i = 0; i < candidate.length && out.length < 24; i += 1) {
    const clean = sanitizeShortcutEntry(candidate[i], i);
    if (!clean) continue;
    let uniqueId = clean.id;
    let bump = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${clean.id}_${bump}`;
      bump += 1;
    }
    seenIds.add(uniqueId);
    out.push({ ...clean, id: uniqueId });
  }
  return out;
}

export function addQuickShortcut(
  list: readonly HomeQuickShortcut[],
  item: HomeQuickShortcut
): HomeQuickShortcut[] {
  const sanitized = sanitizeShortcutEntry(item, list.length);
  if (!sanitized) return [...list];
  const existingIds = new Set(list.map((s) => s.id));
  let id = sanitized.id;
  let bump = 1;
  while (existingIds.has(id)) {
    id = `${sanitized.id}_${bump}`;
    bump += 1;
  }
  return [...list, { ...sanitized, id }].slice(0, 24);
}

export function updateQuickShortcut(
  list: readonly HomeQuickShortcut[],
  id: string,
  patch: Partial<HomeQuickShortcut>
): HomeQuickShortcut[] {
  return list.map((item, idx) => {
    if (item.id !== id) return item;
    const merged = sanitizeShortcutEntry({ ...item, ...patch, id: item.id }, idx);
    return merged ?? item;
  });
}

export function removeQuickShortcut(
  list: readonly HomeQuickShortcut[],
  id: string
): HomeQuickShortcut[] {
  return list.filter((item) => item.id !== id);
}

export function moveQuickShortcut(
  list: readonly HomeQuickShortcut[],
  id: string,
  direction: -1 | 1
): HomeQuickShortcut[] {
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return [...list];
  const target = idx + direction;
  if (target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}
