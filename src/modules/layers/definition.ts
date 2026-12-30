import type { ModuleDefinition } from '@/core/types';

export const layersDefinition: ModuleDefinition = {
  id: 'layers',
  name: 'Layers',
  shortName: 'Layers',
  description: 'Ponte simulada para o app externo de estudos na Cloudflare.',
  route: '/layers',
  tier: 'bridge',
  defaultWeight: 2,
  defaultEnabled: true,
  countsForStreak: true,
};
