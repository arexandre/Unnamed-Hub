export type LoadingVariant = 'fullscreen' | 'panel';

/** Tempo após o qual exibimos o aviso de lentidão + botão de retry. */
export const LOADING_SLOW_AFTER_MS = 9000;
/** Duração da transição de saída do fullscreen. */
export const LOADING_EXIT_MS = 180;
/** Timeout de segurança da barra de rota. */
export const ROUTE_PROGRESS_SAFETY_MS = 8000;

export function resolveLoadingDelay(variant: LoadingVariant, delayMs?: number): number {
  if (typeof delayMs === 'number' && Number.isFinite(delayMs) && delayMs >= 0) {
    return Math.floor(delayMs);
  }
  return variant === 'fullscreen' ? 0 : 150;
}

export function isLoadingSlow(elapsedMs: number): boolean {
  return elapsedMs >= LOADING_SLOW_AFTER_MS;
}

/** Aceita apenas cores hex (#rgb, #rrggbb) — evita injetar CSS arbitrário vindo do localStorage. */
export function sanitizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : null;
}
