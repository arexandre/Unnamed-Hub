import type { ModuleDefinition } from '@/core/types';

export const companeroDefinition: ModuleDefinition = {
  id: 'companero',
  name: 'Compañero Lite',
  shortName: 'Compañero',
  description: 'Registro rápido de refeições e saciedade (1–4).',
  route: '/companero',
  tier: 'mvp',
  defaultWeight: 1,
  defaultEnabled: true,
  countsForStreak: true,
};
