import type { ModuleDefinition } from '@/core/types';

export const academiaDefinition: ModuleDefinition = {
  id: 'academia',
  name: 'Academia Lite',
  shortName: 'Academia',
  description: 'Check-in rápido de treino, turno e energia.',
  route: '/academia',
  tier: 'mvp',
  defaultWeight: 3,
  defaultEnabled: true,
  countsForStreak: true,
};
