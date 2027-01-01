import type { ModuleId } from '../types';

export type SettingsFolderId =
  | 'geral'
  | 'aparencia'
  | 'janelas'
  | 'ofensiva'
  | 'modulos'
  | 'notificacoes'
  | 'dados'
  | 'admin';

export interface SettingsFolderMeta {
  id: SettingsFolderId;
  title: string;
  description: string;
  route: string;
  adminOnly?: boolean;
  synonyms: string[];
}

export interface SettingCatalogItem {
  key: string;
  folder: SettingsFolderId;
  title: string;
  description: string;
  route: string;
  defaultValue: unknown;
  adminOnly?: boolean;
  synonyms: string[];
}

export const DEFAULT_MODULE_ORDER: ModuleId[] = [
  'academia',
  'leitura',
  'avenca',
  'companero',
  'inara',
  'layers',
  'financas',
];

export const SETTINGS_FOLDERS: SettingsFolderMeta[] = [
  {
    id: 'geral',
    title: 'Geral',
    description: 'Perfil, PIN, fuso America/Sao_Paulo, status da IA e sessão.',
    route: '/ajustes/geral',
    synonyms: ['conta', 'perfil', 'pin', 'senha', 'fuso', 'horario', 'sair', 'logout', 'ia', 'gemini'],
  },
  {
    id: 'aparencia',
    title: 'Aparência',
    description: 'Saudação dinâmica, ícone do Hub, paletas de cores e fontes online.',
    route: '/ajustes/aparencia',
    synonyms: ['tema', 'cor', 'cores', 'paleta', 'fonte', 'fontes', 'google fonts', 'icone', 'logo', 'saudacao', 'visual', 'personalizar'],
  },
  {
    id: 'janelas',
    title: 'Janelas de Horário',
    description: 'Criar, editar ou excluir faixas (Manhã, Tarde, Noite).',
    route: '/ajustes/janelas',
    synonyms: ['turno', 'manha', 'tarde', 'noite', 'rotina', 'periodo', 'faixa', 'hora'],
  },
  {
    id: 'ofensiva',
    title: 'Ofensiva e Gamificação',
    description: 'Piso diário, XP/Níveis, conquistas, missões IA e placar da casa.',
    route: '/ajustes/ofensiva',
    synonyms: ['streak', 'escudo', 'xp', 'nivel', 'conquista', 'missao', 'placar', 'bateria', 'pontos'],
  },
  {
    id: 'modulos',
    title: 'Módulos',
    description: 'Ativar, ocultar e ordenar módulos sem apagar dados.',
    route: '/ajustes/modulos',
    synonyms: ['apps', 'feature flag', 'ocultar', 'ordem', 'academia', 'avenca', 'leitura', 'inara', 'layers', 'companero', 'financas'],
  },
  {
    id: 'notificacoes',
    title: 'Notificações',
    description: 'Telegram (1 bot), e-mail Apps Script e stub WhatsApp/Muse.',
    route: '/ajustes/notificacoes',
    synonyms: ['alerta', 'aviso', 'telegram', 'email', 'e-mail', 'apps script', 'whatsapp', 'muse', 'lembrete', 'notificasao'],
  },
  {
    id: 'dados',
    title: 'Dados e Simulação',
    description: 'Exportar JSON e memória .md, simulador de dia e reset seed.',
    route: '/ajustes/dados',
    synonyms: ['exportar', 'backup', 'download', 'json', 'markdown', 'md', 'seed', 'simulador', 'reset'],
  },
  {
    id: 'admin',
    title: 'Admin',
    description: 'Cargos, morador, travas globais, IA por usuário e Cron manual.',
    route: '/ajustes/admin',
    adminOnly: true,
    synonyms: ['pin', 'usuario', 'morador', 'casa', 'permissao', 'cargo', 'trava', 'override', 'cron', 'heartbeat', 'lockout', 'seguranca'],
  },
];

export const SETTINGS_CATALOG: SettingCatalogItem[] = [
  {
    key: 'streak.daily_floor',
    folder: 'ofensiva',
    title: 'Piso diário da ofensiva',
    description: 'Pontuação mínima para manter o streak do dia.',
    route: '/ajustes/ofensiva',
    defaultValue: 4,
    synonyms: ['streak', 'piso', 'pontos', 'minimo', 'bateria', 'ofensiva'],
  },
  {
    key: 'streak.daily_full_goal',
    folder: 'ofensiva',
    title: 'Meta de dia completo',
    description: 'Pontuação cheia da barra diária.',
    route: '/ajustes/ofensiva',
    defaultValue: 7,
    synonyms: ['meta', 'completo', 'teto', 'bateria', 'pontos'],
  },
  {
    key: 'gamification.xp_levels_enabled',
    folder: 'ofensiva',
    title: 'XP e Níveis',
    description: 'Habilitar progressão de XP e níveis pessoais.',
    route: '/ajustes/ofensiva',
    defaultValue: true,
    synonyms: ['xp', 'nivel', 'niveis', 'gamificacao', 'pontos'],
  },
  {
    key: 'gamification.achievements_enabled',
    folder: 'ofensiva',
    title: 'Conquistas',
    description: 'Exibir e acompanhar conquistas desbloqueáveis.',
    route: '/ajustes/ofensiva',
    defaultValue: true,
    synonyms: ['conquistas', 'trofeu', 'badge', 'medalha', 'gamificacao'],
  },
  {
    key: 'gamification.ai_missions_enabled',
    folder: 'ofensiva',
    title: 'Missões da IA',
    description: 'Permitir sugestões de missões na Central da IA.',
    route: '/ajustes/ofensiva',
    defaultValue: false,
    synonyms: ['missoes', 'ia', 'sugestoes', 'gemini', 'desafio'],
  },
  {
    key: 'gamification.household_scoreboard_enabled',
    folder: 'ofensiva',
    title: 'Placar da Casa',
    description: 'Mostrar comparativo leve de tarefas concluídas da casa.',
    route: '/ajustes/ofensiva',
    defaultValue: true,
    synonyms: ['placar', 'casa', 'inara', 'morador', 'ranking'],
  },
  {
    key: 'modules.enabled_map',
    folder: 'modulos',
    title: 'Visibilidade de módulos',
    description: 'Ligar ou desligar cada módulo sem apagar histórico.',
    route: '/ajustes/modulos',
    defaultValue: {
      companero: true,
      academia: true,
      leitura: true,
      avenca: true,
      inara: true,
      layers: true,
      financas: true,
    },
    synonyms: ['modulo', 'apps', 'ocultar', 'mostrar', 'feature flag'],
  },
  {
    key: 'modules.order',
    folder: 'modulos',
    title: 'Ordem dos Apps',
    description: 'Ordenação manual exibida no diretório /apps.',
    route: '/apps',
    defaultValue: DEFAULT_MODULE_ORDER,
    synonyms: ['ordem', 'reordenar', 'apps', 'lista'],
  },
  {
    key: 'modules.highlight_current_window',
    folder: 'modulos',
    title: 'Destacar janela atual no topo',
    description: 'Prioriza módulos do horário atual no diretório /apps.',
    route: '/apps',
    defaultValue: true,
    synonyms: ['destacar', 'horario', 'janela', 'topo', 'apps'],
  },
  {
    key: 'notifications.telegram_enabled',
    folder: 'notificacoes',
    title: 'Telegram (1 bot)',
    description: 'Canal principal de avisos (simulado neste sprint).',
    route: '/ajustes/notificacoes',
    defaultValue: true,
    synonyms: ['telegram', 'bot', 'alerta', 'notificacao', 'notificasao', 'aviso'],
  },
  {
    key: 'notifications.email_digest_enabled',
    folder: 'notificacoes',
    title: 'E-mail (Google Apps Script)',
    description: 'Resumo semanal por e-mail (simulado neste sprint).',
    route: '/ajustes/notificacoes',
    defaultValue: true,
    synonyms: ['email', 'e-mail', 'resumo', 'semanal', 'apps script', 'alerta'],
  },
  {
    key: 'notifications.whatsapp_muse_enabled',
    folder: 'notificacoes',
    title: 'WhatsApp (via Muse)',
    description: 'Adaptador reservado e desativado (stub).',
    route: '/ajustes/notificacoes',
    defaultValue: false,
    synonyms: ['whatsapp', 'muse', 'stub', 'opcional'],
  },
  {
    key: 'export.bundle',
    folder: 'dados',
    title: 'Exportar meus dados (JSON + .md)',
    description: 'Baixar cópia completa do D1 e arquivos de memória da IA.',
    route: '/ajustes/dados',
    defaultValue: null,
    synonyms: ['exportar', 'backup', 'baixar', 'json', 'md', 'markdown'],
  },
  {
    key: 'admin.users_management',
    folder: 'admin',
    title: 'Usuários, PIN, morador e IA',
    description: 'Gerenciar cargos, flag da casa e permissão de IA por usuário.',
    route: '/ajustes/admin',
    defaultValue: null,
    adminOnly: true,
    synonyms: ['pin', 'usuario', 'morador', 'cargo', 'admin', 'casa', 'permissao', 'ia'],
  },
  {
    key: 'appearance.theme',
    folder: 'aparencia',
    title: 'Paleta, ícone e fontes online',
    description: 'Escolher cores, ícone do Hub e fontes do Google Fonts.',
    route: '/ajustes/aparencia',
    defaultValue: null,
    synonyms: ['tema', 'cor', 'cores', 'paleta', 'fonte', 'google fonts', 'display', 'icone', 'logo', 'visual'],
  },
  {
    key: 'appearance.greeting',
    folder: 'aparencia',
    title: 'Saudação dinâmica da Home',
    description: 'Ativar ou personalizar Bom dia / Boa tarde / Boa noite.',
    route: '/ajustes/aparencia',
    defaultValue: null,
    synonyms: ['saudacao', 'nome', 'apelido', 'bom dia', 'boa tarde', 'boa noite', 'home'],
  },
  {
    key: 'admin.cron_heartbeat',
    folder: 'admin',
    title: 'Heartbeat Cron (manual)',
    description: 'Executar batimento e inspecionar job_run_logs.',
    route: '/ajustes/admin',
    defaultValue: null,
    adminOnly: true,
    synonyms: ['cron', 'heartbeat', 'agenda', 'logs', 'worker'],
  },
];

export function getDefaultSettingsMap(): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  for (const item of SETTINGS_CATALOG) {
    if (item.defaultValue !== null) {
      map[item.key] = item.defaultValue;
    }
  }
  return map;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];
  for (let i = 0; i <= a.length; i += 1) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= b.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

function tokenMatchScore(token: string, haystackWords: string[], fullText: string): number {
  if (fullText.includes(token)) return 10;
  let best = 0;
  for (const word of haystackWords) {
    if (word.startsWith(token)) {
      best = Math.max(best, 8);
      continue;
    }
    const maxDist = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
    if (maxDist > 0 && Math.abs(word.length - token.length) <= maxDist) {
      const dist = levenshtein(token, word);
      if (dist <= maxDist) {
        best = Math.max(best, 6 - dist);
      }
    }
  }
  return best;
}

export interface FuzzySettingResult {
  id: string;
  folder: SettingsFolderId;
  folderTitle: string;
  title: string;
  description: string;
  route: string;
  score: number;
}

export function fuzzySearchSettings(query: string, isAdmin: boolean): FuzzySettingResult[] {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return [];
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  const folderMap = new Map(SETTINGS_FOLDERS.map((f) => [f.id, f]));
  const results: FuzzySettingResult[] = [];

  for (const item of SETTINGS_CATALOG) {
    if (item.adminOnly && !isAdmin) continue;
    const folder = folderMap.get(item.folder);
    const fullText = normalizeText(
      [item.title, item.description, folder?.title ?? '', ...item.synonyms, ...(folder?.synonyms ?? [])].join(' ')
    );
    const words = fullText.split(/[^a-z0-9]+/).filter(Boolean);

    let totalScore = 0;
    let allMatched = true;
    for (const token of tokens) {
      const score = tokenMatchScore(token, words, fullText);
      if (score === 0) {
        allMatched = false;
        break;
      }
      totalScore += score;
    }
    if (allMatched && totalScore > 0) {
      results.push({
        id: item.key,
        folder: item.folder,
        folderTitle: folder?.title ?? item.folder,
        title: item.title,
        description: item.description,
        route: item.route,
        score: totalScore,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}
