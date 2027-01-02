export type HubModuleKey =
  | 'academia'
  | 'leitura'
  | 'companero'
  | 'avenca'
  | 'inara'
  | 'financas'
  | 'layers'
  | 'metas'
  | 'calendario';

export type HubModuleCategory = 'habits' | 'life' | 'study' | 'planning';

export type HubModuleMaturity = 'core' | 'mvp_ready_for_port' | 'awaiting_port';

export type HubModuleIconKey = HubModuleKey;

export interface HubModuleRegistryEntry {
  key: HubModuleKey;
  label: string;
  shortDescription: string;
  route: string;
  iconKey: HubModuleIconKey;
  category: HubModuleCategory;
  maturity: HubModuleMaturity;
  supportsStreak: boolean;
  supportsCalendar: boolean;
  supportsQuickAdd: boolean;
  supportsAiContext: boolean;
  requiresHousehold: boolean;
  defaultEnabled: boolean;
}

export const HUB_MATURITY_LABELS: Record<HubModuleMaturity, string> = {
  core: 'Core',
  mvp_ready_for_port: 'Pronto p/ port',
  awaiting_port: 'Aguardando port',
};

export const HUB_CATEGORY_LABELS: Record<HubModuleCategory, string> = {
  habits: 'Hábitos',
  life: 'Vida & Casa',
  study: 'Estudo & Leitura',
  planning: 'Planejamento',
};

export const HUB_MODULES_REGISTRY: readonly HubModuleRegistryEntry[] = [
  {
    key: 'academia',
    label: 'Academia',
    shortDescription: 'Creatina, treinos diários e bioimpedância com histórico.',
    route: '/academia',
    iconKey: 'academia',
    category: 'habits',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'leitura',
    label: 'Leitura',
    shortDescription: 'Estante de livros, páginas lidas e metas de leitura.',
    route: '/leitura',
    iconKey: 'leitura',
    category: 'study',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'companero',
    label: 'Compañero',
    shortDescription: 'Hidratação, refeições, kcal, proteína e atalhos rápidos.',
    route: '/companero',
    iconKey: 'companero',
    category: 'habits',
    maturity: 'mvp_ready_for_port',
    supportsStreak: true,
    supportsCalendar: false,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'avenca',
    label: 'Avenca',
    shortDescription: 'Rotinas de manhã e noite, etapas e catálogo de produtos.',
    route: '/avenca',
    iconKey: 'avenca',
    category: 'habits',
    maturity: 'mvp_ready_for_port',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'inara',
    label: 'Inara (Casa)',
    shortDescription: 'Tarefas domésticas, lista de compras e notas compartilhadas.',
    route: '/inara',
    iconKey: 'inara',
    category: 'life',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: true,
    defaultEnabled: true,
  },
  {
    key: 'financas',
    label: 'Finanças',
    shortDescription: 'Contas, lançamentos em centavos, contas fixas, tetos e divisão da casa.',
    route: '/financas',
    iconKey: 'financas',
    category: 'life',
    maturity: 'core',
    supportsStreak: false,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'layers',
    label: 'Layers',
    shortDescription: 'Aguardando migração completa (R2 + trilhas + player).',
    route: '/layers',
    iconKey: 'layers',
    category: 'study',
    maturity: 'awaiting_port',
    supportsStreak: true,
    supportsCalendar: false,
    supportsQuickAdd: false,
    supportsAiContext: false,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'metas',
    label: 'Metas',
    shortDescription: 'Objetivos ativos, prazos e acompanhamento de progresso.',
    route: '/metas',
    iconKey: 'metas',
    category: 'planning',
    maturity: 'core',
    supportsStreak: false,
    supportsCalendar: true,
    supportsQuickAdd: false,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
  {
    key: 'calendario',
    label: 'Super Calendário',
    shortDescription: 'Mês, semana, agenda, recorrências, finanças e .ics.',
    route: '/calendario',
    iconKey: 'calendario',
    category: 'planning',
    maturity: 'core',
    supportsStreak: false,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
  },
];

export const ALL_HUB_MODULE_KEYS: readonly HubModuleKey[] = [
  'academia',
  'leitura',
  'companero',
  'avenca',
  'inara',
  'financas',
  'layers',
  'metas',
  'calendario',
];

export const HUB_MODULE_MAP: Record<HubModuleKey, HubModuleRegistryEntry> = Object.fromEntries(
  HUB_MODULES_REGISTRY.map((entry) => [entry.key, entry])
) as Record<HubModuleKey, HubModuleRegistryEntry>;

const REGISTERED_MODULE_SET = new Set<string>(ALL_HUB_MODULE_KEYS);

export function getHubModule(key: HubModuleKey): HubModuleRegistryEntry {
  return HUB_MODULE_MAP[key];
}

export function isRegisteredModuleKey(value: string): value is HubModuleKey {
  return REGISTERED_MODULE_SET.has(value);
}

export function getHubModulesByCategory(category: HubModuleCategory): HubModuleRegistryEntry[] {
  return HUB_MODULES_REGISTRY.filter((entry) => entry.category === category);
}
