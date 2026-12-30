import type { HubState } from '../types';

/**
 * Persistence contract designed so swapping LocalStorage for Cloudflare D1
 * (via Worker API routes or Server Actions) requires zero UI rewrites.
 */
export interface IHubRepository {
  readonly driverName: string;
  load(): Promise<HubState>;
  save(state: HubState): Promise<void>;
  reset(): Promise<HubState>;
}

/**
 * Synchronous local adapter used by the client-side prototype for instant feedback
 * while remaining compatible with the async IHubRepository contract.
 */
export interface ISyncHubRepository extends IHubRepository {
  loadSync(): HubState;
  saveSync(state: HubState): void;
  resetSync(): HubState;
}
