import type { ModuleDefinition } from '@/core/types';

export const avencaDefinition: ModuleDefinition = {
  id: 'avenca',
  name: 'Avenca Lite',
  shortName: 'Avenca',
  description: 'Rotinas diárias de Manhã e Noite com checklist.',
  route: '/avenca',
  tier: 'mvp',
  defaultWeight: 2,
  defaultEnabled: true,
  countsForStreak: true,
};
