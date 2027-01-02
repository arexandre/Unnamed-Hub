'use client';

import { createId } from '../id';
import type { LogicalDate, ModuleId } from '../types';

export interface QueuedCheckinEvent {
  clientEventId: string;
  moduleId: ModuleId;
  actionType: string;
  scope: 'user' | 'household' | 'global';
  points: number;
  label: string;
  payload: Record<string, unknown>;
  logicalDate: LogicalDate;
  createdAt: string;
}

const QUEUE_KEY = 'hub_offline_checkin_queue_v1';
const listeners = new Set<(count: number) => void>();

function readQueue(): QueuedCheckinEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedCheckinEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Storage quota fallback.
  }
  for (const listener of listeners) {
    listener(items.length);
  }
}

export function getPendingQueueCount(): number {
  return readQueue().length;
}

export function subscribeQueueCount(listener: (count: number) => void): () => void {
  listeners.add(listener);
  listener(readQueue().length);
  return () => {
    listeners.delete(listener);
  };
}

export function generateClientEventId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return createId('cli');
}

function enqueue(item: QueuedCheckinEvent): void {
  const queue = readQueue();
  if (queue.some((q) => q.clientEventId === item.clientEventId)) return;
  writeQueue([...queue, item]);
}

export function removeFromQueue(clientEventId: string): boolean {
  const queue = readQueue();
  const next = queue.filter((q) => q.clientEventId !== clientEventId);
  if (next.length !== queue.length) {
    writeQueue(next);
    return true;
  }
  return false;
}

async function postEvent(item: QueuedCheckinEvent): Promise<{ ok: boolean; status: number }> {
  const response = await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });
  return { ok: response.ok, status: response.status };
}

export interface SendCheckinResult {
  clientEventId: string;
  synced: boolean;
  queued: boolean;
}

export async function sendOrQueueCheckin(
  input: Omit<QueuedCheckinEvent, 'clientEventId' | 'createdAt'> & {
    clientEventId?: string;
    createdAt?: string;
  }
): Promise<SendCheckinResult> {
  const item: QueuedCheckinEvent = {
    clientEventId: input.clientEventId ?? generateClientEventId(),
    createdAt: input.createdAt ?? new Date().toISOString(),
    moduleId: input.moduleId,
    actionType: input.actionType,
    scope: input.scope,
    points: input.points,
    label: input.label,
    payload: input.payload,
    logicalDate: input.logicalDate,
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueue(item);
    return { clientEventId: item.clientEventId, synced: false, queued: true };
  }

  try {
    const res = await postEvent(item);
    if (res.ok) {
      return { clientEventId: item.clientEventId, synced: true, queued: false };
    }
    // 5xx or transient errors get queued; 401/403/400 do not loop forever.
    if (res.status >= 500) {
      enqueue(item);
      return { clientEventId: item.clientEventId, synced: false, queued: true };
    }
    return { clientEventId: item.clientEventId, synced: false, queued: false };
  } catch {
    enqueue(item);
    return { clientEventId: item.clientEventId, synced: false, queued: true };
  }
}

let flushingPromise: Promise<{ flushed: number; remaining: number }> | null = null;

export async function flushCheckinQueue(): Promise<{ flushed: number; remaining: number }> {
  if (flushingPromise) return flushingPromise;
  flushingPromise = (async () => {
    const items = readQueue();
    if (items.length === 0) return { flushed: 0, remaining: 0 };

    const remaining: QueuedCheckinEvent[] = [];
    let flushed = 0;

    for (const item of items) {
      try {
        const res = await postEvent(item);
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 401)) {
          if (res.ok) flushed += 1;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }

    writeQueue(remaining);
    return { flushed, remaining: remaining.length };
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
}
