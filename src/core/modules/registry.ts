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

export type HubModuleLogoKey =
  | 'dumbbell_bar'
  | 'open_book'
  | 'utensils_spark'
  | 'leaf_branch'
  | 'house_flame'
  | 'wallet_coin'
  | 'layers_stack'
  | 'target_star'
  | 'calendar_grid';

export interface HubModuleSubNavItem {
  key: string;
  label: string;
  href: string;
  iconKey: string;
  primary?: boolean;
}

export interface HubModuleQuickAction {
  id: string;
  label: string;
  description: string;
  iconKey: string;
  kind: 'navigate' | 'api_post' | 'open_player' | 'open_modal';
  target: string;
  method?: 'POST' | 'PATCH';
  payload?: Record<string, unknown>;
}

export interface HubModuleRegistryEntry {
  key: HubModuleKey;
  label: string;
  shortLabel?: string;
  shortDescription: string;
  route: string;
  iconKey: HubModuleIconKey;
  accentToken: HubModuleKey;
  logoIconKey: HubModuleLogoKey;
  settingsRoute: string;
  category: HubModuleCategory;
  maturity: HubModuleMaturity;
  supportsStreak: boolean;
  supportsCalendar: boolean;
  supportsQuickAdd: boolean;
  supportsAiContext: boolean;
  requiresHousehold: boolean;
  defaultEnabled: boolean;
  themeKey?: string;
  subNav?: readonly HubModuleSubNavItem[];
  quickActions?: readonly HubModuleQuickAction[];
}

export const HUB_MATURITY_LABELS: Record<HubModuleMaturity, string> = {
  core: 'Ativo',
  mvp_ready_for_port: 'Ativo',
  awaiting_port: 'Em breve',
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
    accentToken: 'academia',
    logoIconKey: 'dumbbell_bar',
    settingsRoute: '/ajustes/modulos/academia',
    category: 'habits',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'academia',
  },
  {
    key: 'leitura',
    label: 'Leitura',
    shortDescription: 'Estante de livros, páginas lidas e metas de leitura.',
    route: '/leitura',
    iconKey: 'leitura',
    accentToken: 'leitura',
    logoIconKey: 'open_book',
    settingsRoute: '/ajustes/modulos/leitura',
    category: 'study',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'leitura',
  },
  {
    key: 'companero',
    label: 'Compañero',
    shortDescription: 'Hidratação, refeições, kcal, proteína e atalhos rápidos.',
    route: '/companero',
    iconKey: 'companero',
    accentToken: 'companero',
    logoIconKey: 'utensils_spark',
    settingsRoute: '/ajustes/modulos/companero',
    category: 'habits',
    maturity: 'mvp_ready_for_port',
    supportsStreak: true,
    supportsCalendar: false,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'companero',
  },
  {
    key: 'avenca',
    label: 'Avenca',
    shortDescription: 'Rotinas de manhã e noite, bancada, SOS e catálogo de skincare.',
    route: '/avenca',
    iconKey: 'avenca',
    accentToken: 'avenca',
    logoIconKey: 'leaf_branch',
    settingsRoute: '/ajustes/modulos/avenca',
    category: 'habits',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'avenca',
    subNav: [
      { key: 'hoje', label: 'Hoje', href: '/avenca', iconKey: 'sun', primary: true },
      { key: 'bancada', label: 'Bancada', href: '/avenca/bancada', iconKey: 'flask', primary: true },
      { key: 'playlists', label: 'Playlists', href: '/avenca/playlists', iconKey: 'list', primary: true },
      { key: 'sos', label: 'SOS', href: '/avenca/sos', iconKey: 'shield_alert', primary: true },
      { key: 'perfil', label: 'Perfil', href: '/avenca/perfil', iconKey: 'user' },
      { key: 'estatisticas', label: 'Estatísticas', href: '/avenca/estatisticas', iconKey: 'bar_chart' },
      { key: 'ajustes', label: 'Ajustes', href: '/avenca/ajustes', iconKey: 'settings' },
    ],
    quickActions: [
      {
        id: 'avenca_player',
        label: 'Iniciar rotina guiada (Lavabo)',
        description: 'Abre o player imersivo com timer e ordem fisiológica',
        iconKey: 'play',
        kind: 'open_player',
        target: '/avenca?player=1',
      },
      {
        id: 'avenca_checkin',
        label: 'Marcar rotina feita (sem player)',
        description: 'Check-in desassistido do turno atual em 1 toque',
        iconKey: 'check',
        kind: 'api_post',
        target: '/api/avenca/logs',
        payload: { mode: 'unassisted', completedStepIds: [] },
      },
      {
        id: 'avenca_spf',
        label: 'Reforçar FPS (+1)',
        description: 'Registra reaplicação solar (+15 pts na planta)',
        iconKey: 'sun',
        kind: 'api_post',
        target: '/api/avenca/profile',
        method: 'PATCH',
        payload: { action: 'spf_boost' },
      },
      {
        id: 'avenca_pulse',
        label: 'Pulso rápido do dia',
        description: 'Abre o registro sensorial e gatilhos das últimas 24h',
        iconKey: 'activity',
        kind: 'open_modal',
        target: '/avenca?pulse=1',
      },
    ],
  },
  {
    key: 'inara',
    label: 'Inara (Casa)',
    shortLabel: 'Inara',
    shortDescription: 'Pontuação da casa, tarefas com clima, compras rápidas, jornal e finanças.',
    route: '/inara',
    iconKey: 'inara',
    accentToken: 'inara',
    logoIconKey: 'house_flame',
    settingsRoute: '/ajustes/modulos/inara',
    category: 'life',
    maturity: 'core',
    supportsStreak: true,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: true,
    defaultEnabled: true,
    themeKey: 'inara',
    subNav: [
      { key: 'inicio', label: 'Início', href: '/inara', iconKey: 'home', primary: true },
      { key: 'tarefas', label: 'Tarefas', href: '/inara/tarefas', iconKey: 'list', primary: true },
      { key: 'compras', label: 'Compras', href: '/inara/compras', iconKey: 'shopping_cart', primary: true },
      { key: 'financas', label: 'Finanças', href: '/inara/financas', iconKey: 'wallet', primary: true },
      { key: 'jornal', label: 'Jornal', href: '/inara/jornal', iconKey: 'newspaper' },
      { key: 'chat', label: 'Chat', href: '/inara/chat', iconKey: 'message_square' },
      { key: 'despensa', label: 'Despensa · Em breve', href: '/inara/despensa', iconKey: 'package' },
      { key: 'receitas', label: 'Receitas · Em breve', href: '/inara/receitas', iconKey: 'chef_hat' },
      { key: 'ajustes', label: 'Ajustes', href: '/inara/ajustes', iconKey: 'settings' },
    ],
    quickActions: [
      {
        id: 'inara_new_task',
        label: 'Nova tarefa da casa',
        description: 'Cria tarefa com divisão justa entre moradores',
        iconKey: 'plus',
        kind: 'navigate',
        target: '/inara/tarefas?new=1',
      },
      {
        id: 'inara_new_shopping',
        label: 'Adicionar item na lista',
        description: 'Inclui itens na lista de compras em 1 linha',
        iconKey: 'shopping_cart',
        kind: 'navigate',
        target: '/inara/compras?new=1',
      },
      {
        id: 'inara_new_journal',
        label: 'Aviso no Jornal da Casa',
        description: 'Publica recado ou lê a edição diária da casa',
        iconKey: 'newspaper',
        kind: 'navigate',
        target: '/inara/jornal',
      },
      {
        id: 'inara_finances',
        label: 'Ver finanças da casa',
        description: 'Abre despesas compartilhadas e contas a vencer',
        iconKey: 'wallet',
        kind: 'navigate',
        target: '/inara/financas',
      },
      {
        id: 'inara_open_full',
        label: 'Abrir Inara completa →',
        description: 'Ir para a Pontuação da Casa e resumo diário',
        iconKey: 'home',
        kind: 'navigate',
        target: '/inara',
      },
    ],
  },
  {
    key: 'financas',
    label: 'Finanças',
    shortDescription: 'Contas, lançamentos, contas fixas, limites e divisão da casa.',
    route: '/financas',
    iconKey: 'financas',
    accentToken: 'financas',
    logoIconKey: 'wallet_coin',
    settingsRoute: '/ajustes/modulos/financas',
    category: 'life',
    maturity: 'core',
    supportsStreak: false,
    supportsCalendar: true,
    supportsQuickAdd: true,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'financas',
  },
  {
    key: 'layers',
    label: 'Layers',
    shortDescription: 'Trilhas de estudo, aulas e prática guiada — em breve.',
    route: '/layers',
    iconKey: 'layers',
    accentToken: 'layers',
    logoIconKey: 'layers_stack',
    settingsRoute: '/ajustes/modulos/layers',
    category: 'study',
    maturity: 'awaiting_port',
    supportsStreak: true,
    supportsCalendar: false,
    supportsQuickAdd: false,
    supportsAiContext: false,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'layers',
  },
  {
    key: 'metas',
    label: 'Metas',
    shortDescription: 'Objetivos ativos, prazos e acompanhamento de progresso.',
    route: '/metas',
    iconKey: 'metas',
    accentToken: 'metas',
    logoIconKey: 'target_star',
    settingsRoute: '/ajustes/modulos/metas',
    category: 'planning',
    maturity: 'core',
    supportsStreak: false,
    supportsCalendar: true,
    supportsQuickAdd: false,
    supportsAiContext: true,
    requiresHousehold: false,
    defaultEnabled: true,
    themeKey: 'metas',
  },
  {
    key: 'calendario',
    label: 'Super Calendário',
    shortLabel: 'Calendário',
    shortDescription: 'Mês, semana, agenda, recorrências, finanças e Google Agenda.',
    route: '/calendario',
    iconKey: 'calendario',
    accentToken: 'calendario',
    logoIconKey: 'calendar_grid',
    settingsRoute: '/ajustes/modulos/calendario',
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

export function findActiveModuleByPathname(
  pathname: string | null | undefined
): HubModuleRegistryEntry | null {
  if (!pathname) return null;
  for (const mod of HUB_MODULES_REGISTRY) {
    if (pathname === mod.route || pathname.startsWith(`${mod.route}/`)) {
      return mod;
    }
  }
  return null;
}
