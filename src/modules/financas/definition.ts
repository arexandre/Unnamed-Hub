import type { ModuleDefinition } from '@/core/types';
import { HUB_MODULE_MAP } from '@/core/modules/registry';

export const financasDefinition: ModuleDefinition = {
  id: 'financas',
  name: HUB_MODULE_MAP.financas.label,
  shortName: HUB_MODULE_MAP.financas.label,
  description: HUB_MODULE_MAP.financas.shortDescription,
  route: HUB_MODULE_MAP.financas.route,
  tier: 'mvp',
  defaultWeight: 0,
  defaultEnabled: HUB_MODULE_MAP.financas.defaultEnabled,
  countsForStreak: HUB_MODULE_MAP.financas.supportsStreak,
};
