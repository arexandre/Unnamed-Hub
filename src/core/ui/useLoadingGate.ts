import { useEffect, useState } from 'react';
import { LOADING_EXIT_MS } from './loadingTiming';

/**
 * Mantém o overlay montado por LOADING_EXIT_MS após `loading` virar false,
 * permitindo a transição de saída (fade) sem corte seco.
 */
export function useLoadingGate(loading: boolean): { mounted: boolean; exiting: boolean } {
  const [mounted, setMounted] = useState(loading);

  useEffect(() => {
    if (loading) {
      setMounted(true);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), LOADING_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [loading]);

  return { mounted: loading || mounted, exiting: !loading };
}
