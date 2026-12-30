import type { HubState } from '../types';
import type { ISyncHubRepository } from './interfaces';
import {
  createInitialSeed,
  DEFAULT_ENABLED_MODULES,
  HUB_SCHEMA_VERSION,
} from './seed';
import { DEFAULT_DAILY_FLOOR, DEFAULT_DAILY_FULL_GOAL, DEFAULT_MODULE_WEIGHTS } from '../streak';

const STORAGE_KEY = 'hub_prototype_state_v1';

function migrateState(raw: unknown): HubState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<HubState>;
  if (candidate.schemaVersion !== HUB_SCHEMA_VERSION) {
    // Future schema migrations live here before resetting.
    return null;
  }
  if (!candidate.settings || !Array.isArray(candidate.events) || !Array.isArray(candidate.goals)) {
    return null;
  }

  return {
    ...createInitialSeed(),
    ...candidate,
    settings: {
      dailyFloor:
        typeof candidate.settings.dailyFloor === 'number'
          ? candidate.settings.dailyFloor
          : DEFAULT_DAILY_FLOOR,
      dailyFullGoal:
        typeof candidate.settings.dailyFullGoal === 'number'
          ? candidate.settings.dailyFullGoal
          : DEFAULT_DAILY_FULL_GOAL,
      simulatedDayOffset:
        typeof candidate.settings.simulatedDayOffset === 'number'
          ? candidate.settings.simulatedDayOffset
          : 0,
      enabledModules: {
        ...DEFAULT_ENABLED_MODULES,
        ...(candidate.settings.enabledModules ?? {}),
      },
      moduleWeights: {
        ...DEFAULT_MODULE_WEIGHTS,
        ...(candidate.settings.moduleWeights ?? {}),
      },
    },
  };
}

export class LocalStorageHubRepository implements ISyncHubRepository {
  readonly driverName = 'localStorage';

  loadSync(): HubState {
    if (typeof window === 'undefined') {
      return createInitialSeed();
    }

    try {
      const serialized = window.localStorage.getItem(STORAGE_KEY);
      if (!serialized) {
        const seed = createInitialSeed();
        this.saveSync(seed);
        return seed;
      }
      const parsed = JSON.parse(serialized);
      const migrated = migrateState(parsed);
      if (!migrated) {
        const seed = createInitialSeed();
        this.saveSync(seed);
        return seed;
      }
      return migrated;
    } catch {
      const seed = createInitialSeed();
      this.saveSync(seed);
      return seed;
    }
  }

  saveSync(state: HubState): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota or privacy mode fallback: keep app usable in memory.
    }
  }

  resetSync(): HubState {
    const seed = createInitialSeed();
    this.saveSync(seed);
    return seed;
  }

  async load(): Promise<HubState> {
    return this.loadSync();
  }

  async save(state: HubState): Promise<void> {
    this.saveSync(state);
  }

  async reset(): Promise<HubState> {
    return this.resetSync();
  }
}

export const hubRepository: ISyncHubRepository = new LocalStorageHubRepository();
