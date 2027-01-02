import type { AvencaSubview } from './types';

export interface AvencaNavItem {
  key: AvencaSubview;
  label: string;
  availableIn8A: boolean;
}

export const AVENCA_NAV_ITEMS: readonly AvencaNavItem[] = [
  { key: 'hoje', label: 'Hoje', availableIn8A: true },
  { key: 'bancada', label: 'Bancada', availableIn8A: true },
  { key: 'playlists', label: 'Playlists', availableIn8A: true },
  { key: 'sos', label: 'SOS', availableIn8A: false },
  { key: 'perfil', label: 'Perfil', availableIn8A: false },
  { key: 'estatisticas', label: 'Estatísticas', availableIn8A: false },
  { key: 'amigos', label: 'Amigos', availableIn8A: false },
];

export function avencaHref(
  basePath: string,
  subview: AvencaSubview = 'hoje',
  query?: Record<string, string | number | boolean | undefined>
): string {
  const cleanBase = basePath.replace(/\/+$/, '') || '/avenca';
  const path = subview === 'hoje' ? cleanBase : `${cleanBase}/${subview}`;
  if (!query) return path;

  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === false) continue;
    params.set(k, v === true ? '1' : String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
