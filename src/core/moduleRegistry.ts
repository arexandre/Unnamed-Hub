import { academiaDefinition } from '@/modules/academia/definition';
import { avencaDefinition } from '@/modules/avenca/definition';
import { companeroDefinition } from '@/modules/companero/definition';
import { financasDefinition } from '@/modules/financas/definition';
import { inaraDefinition } from '@/modules/inara/definition';
import { layersDefinition } from '@/modules/layers/definition';
import { leituraDefinition } from '@/modules/leitura/definition';
import type { ModuleDefinition, ModuleId } from './types';

export const MODULE_REGISTRY: ModuleDefinition[] = [
  academiaDefinition,
  leituraDefinition,
  avencaDefinition,
  companeroDefinition,
  inaraDefinition,
  layersDefinition,
  financasDefinition,
];

export const MODULE_MAP: Record<ModuleId, ModuleDefinition> = {
  companero: companeroDefinition,
  academia: academiaDefinition,
  leitura: leituraDefinition,
  avenca: avencaDefinition,
  inara: inaraDefinition,
  layers: layersDefinition,
  financas: financasDefinition,
};

export function getEnabledModules(enabledMap: Record<ModuleId, boolean>): ModuleDefinition[] {
  return MODULE_REGISTRY.filter((mod) => enabledMap[mod.id] !== false);
}

export function getStreakModules(): ModuleDefinition[] {
  return MODULE_REGISTRY.filter((mod) => mod.countsForStreak);
}
