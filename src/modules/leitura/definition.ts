import type { ModuleDefinition } from '@/core/types';

export const leituraDefinition: ModuleDefinition = {
  id: 'leitura',
  name: 'Leitura Lite',
  shortName: 'Leitura',
  description: 'Livro atual, progresso e registro de páginas ou minutos.',
  route: '/leitura',
  tier: 'mvp',
  defaultWeight: 2,
  defaultEnabled: true,
  countsForStreak: true,
};
