import type { ModuleDefinition } from '@/core/types';
import { HUB_MODULE_MAP } from '@/core/modules/registry';

export const layersDefinition: ModuleDefinition = {
  id: 'layers',
  name: HUB_MODULE_MAP.layers.label,
  shortName: HUB_MODULE_MAP.layers.label,
  description: HUB_MODULE_MAP.layers.shortDescription,
  route: HUB_MODULE_MAP.layers.route,
  tier: 'bridge',
  defaultWeight: 2,
  defaultEnabled: HUB_MODULE_MAP.layers.defaultEnabled,
  countsForStreak: HUB_MODULE_MAP.layers.supportsStreak,
};
