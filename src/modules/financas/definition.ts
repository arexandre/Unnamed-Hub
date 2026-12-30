import type { ModuleDefinition } from '@/core/types';

export const financasDefinition: ModuleDefinition = {
  id: 'financas',
  name: 'Finanças Lite',
  shortName: 'Finanças',
  description: 'Preview enxuto de Fase 3 para gastos e economias.',
  route: '/financas',
  tier: 'preview',
  defaultWeight: 0,
  defaultEnabled: true,
  countsForStreak: false,
};
