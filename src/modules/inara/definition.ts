import type { ModuleDefinition } from '@/core/types';

export const inaraDefinition: ModuleDefinition = {
  id: 'inara',
  name: 'Inara Lite',
  shortName: 'Inara',
  description: 'Tarefas da casa, prévia Telegram e visão Morador.',
  route: '/inara',
  tier: 'mvp',
  defaultWeight: 1,
  defaultEnabled: true,
  countsForStreak: true,
};
