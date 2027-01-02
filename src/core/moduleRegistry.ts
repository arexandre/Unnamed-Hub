import { academiaDefinition } from '@/modules/academia/definition';
import { avencaDefinition } from '@/modules/avenca/definition';
import { companeroDefinition } from '@/modules/companero/definition';
import { financasDefinition } from '@/modules/financas/definition';
import { inaraDefinition } from '@/modules/inara/definition';
import { layersDefinition } from '@/modules/layers/definition';
import { leituraDefinition } from '@/modules/leitura/definition';
import { HUB_MODULE_MAP } from './modules/registry';
import type { ModuleDefinition, ModuleId } from './types';

function withRegistryMeta(def: ModuleDefinition): ModuleDefinition {
  const meta = HUB_MODULE_MAP[def.id];
  return {
    ...def,
    name: meta.label,
    description: meta.shortDescription,
    route: meta.route,
    defaultEnabled: meta.defaultEnabled,
    countsForStreak: meta.supportsStreak,
  };
}

const resolvedAcademia = withRegistryMeta(academiaDefinition);
const resolvedLeitura = withRegistryMeta(leituraDefinition);
const resolvedAvenca = withRegistryMeta(avencaDefinition);
const resolvedCompanero = withRegistryMeta(companeroDefinition);
const resolvedInara = withRegistryMeta(inaraDefinition);
const resolvedLayers = withRegistryMeta(layersDefinition);
const resolvedFinancas = withRegistryMeta(financasDefinition);

export const MODULE_REGISTRY: ModuleDefinition[] = [
  resolvedAcademia,
  resolvedLeitura,
  resolvedAvenca,
  resolvedCompanero,
  resolvedInara,
  resolvedLayers,
  resolvedFinancas,
];

export const MODULE_MAP: Record<ModuleId, ModuleDefinition> = {
  companero: resolvedCompanero,
  academia: resolvedAcademia,
  leitura: resolvedLeitura,
  avenca: resolvedAvenca,
  inara: resolvedInara,
  layers: resolvedLayers,
  financas: resolvedFinancas,
};

export function getEnabledModules(enabledMap: Record<ModuleId, boolean>): ModuleDefinition[] {
  return MODULE_REGISTRY.filter((mod) => enabledMap[mod.id] !== false);
}

export function getStreakModules(): ModuleDefinition[] {
  return MODULE_REGISTRY.filter((mod) => mod.countsForStreak);
}
