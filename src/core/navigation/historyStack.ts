export const NAV_HISTORY_STORAGE_KEY = 'hub_nav_history_v1';

export function pushHistoryPath(
  stack: readonly string[],
  path: string,
  maxLen = 30
): string[] {
  const clean = path.trim();
  if (!clean) return [...stack];
  if (stack.length > 0 && stack[stack.length - 1] === clean) {
    return [...stack];
  }
  // If navigating back to the immediately previous entry, collapse the top entry.
  if (stack.length >= 2 && stack[stack.length - 2] === clean) {
    return stack.slice(0, stack.length - 1);
  }
  const next = [...stack, clean];
  if (next.length > maxLen) {
    return next.slice(next.length - maxLen);
  }
  return next;
}

export function popHistoryPath(stack: readonly string[]): string[] {
  if (stack.length <= 1) return [...stack];
  return stack.slice(0, stack.length - 1);
}

export function resolveBackTarget(
  stack: readonly string[],
  currentPath: string,
  fallbackHref = '/'
): { useRouterBack: boolean; fallbackHref: string } {
  const cleanFallback = fallbackHref.trim() || '/';
  if (stack.length >= 2) {
    const prev = stack[stack.length - 2];
    if (prev && prev !== currentPath) {
      return { useRouterBack: true, fallbackHref: cleanFallback };
    }
  }
  return { useRouterBack: false, fallbackHref: cleanFallback };
}
