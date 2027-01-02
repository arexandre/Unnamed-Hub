'use client';

import { useCallback, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  NAV_HISTORY_STORAGE_KEY,
  popHistoryPath,
  pushHistoryPath,
  resolveBackTarget,
} from './historyStack';

function readStack(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(NAV_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStack(stack: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(NAV_HISTORY_STORAGE_KEY, JSON.stringify(stack));
  } catch {
    // Ignore storage quota issues.
  }
}

export function useTrackHubHistory(pathname: string | null): void {
  useEffect(() => {
    if (!pathname) return;
    const next = pushHistoryPath(readStack(), pathname);
    writeStack(next);
  }, [pathname]);
}

export function useHubBackNavigation(fallbackHref = '/'): () => void {
  const router = useRouter();
  const pathname = usePathname() ?? '/';

  return useCallback(() => {
    const stack = readStack();
    const decision = resolveBackTarget(stack, pathname, fallbackHref);
    if (decision.useRouterBack && typeof window !== 'undefined' && window.history.length > 1) {
      writeStack(popHistoryPath(stack));
      router.back();
      return;
    }
    router.push(decision.fallbackHref);
  }, [fallbackHref, pathname, router]);
}
