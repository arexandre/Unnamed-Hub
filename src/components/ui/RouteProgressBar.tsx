'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ROUTE_PROGRESS_SAFETY_MS } from '@/core/ui/loadingTiming';
import styles from './RouteProgressBar.module.scss';

type Phase = 'idle' | 'running' | 'done';

function RouteProgressBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() ?? ''}`;
  const [phase, setPhase] = useState<Phase>('idle');
  const safetyRef = useRef<number | null>(null);
  const doneRef = useRef<number | null>(null);
  const lastKeyRef = useRef(routeKey);

  const clearTimers = useCallback(() => {
    if (safetyRef.current !== null) window.clearTimeout(safetyRef.current);
    if (doneRef.current !== null) window.clearTimeout(doneRef.current);
    safetyRef.current = null;
    doneRef.current = null;
  }, []);

  const finish = useCallback(() => {
    clearTimers();
    setPhase('done');
    doneRef.current = window.setTimeout(() => setPhase('idle'), 260);
  }, [clearTimers]);

  // Finaliza quando a rota muda.
  useEffect(() => {
    if (lastKeyRef.current !== routeKey) {
      lastKeyRef.current = routeKey;
      finish();
    }
  }, [routeKey, finish]);

  // Inicia no clique em links internos.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      clearTimers();
      setPhase('running');
      safetyRef.current = window.setTimeout(finish, ROUTE_PROGRESS_SAFETY_MS);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimers();
    };
  }, [clearTimers, finish]);

  if (phase === 'idle') return null;
  return (
    <div className={styles.track} aria-hidden="true">
      <span className={`${styles.bar} ${phase === 'done' ? styles.done : styles.running}`} />
    </div>
  );
}

export function RouteProgressBar() {
  return (
    <React.Suspense fallback={null}>
      <RouteProgressBarInner />
    </React.Suspense>
  );
}
