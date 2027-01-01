import { buildCssFontStack, sanitizeGoogleFontName } from './googleFonts';

export type BrandIconKey = 'stars' | 'fish' | 'leaf' | 'sun' | 'heart' | 'monogram';

export type PalettePresetKey =
  | 'editorial'
  | 'botanical'
  | 'berry'
  | 'royal_butter'
  | 'graphite'
  | 'custom';

export interface PaletteTokens {
  bgCanvas: string;
  bgSurface: string;
  bgSubtle: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  brandPrimary: string;
  brandPrimaryHover: string;
  brandPrimarySoft: string;
  accentGreen: string;
  accentGreenSoft: string;
  accentRed: string;
  accentRedSoft: string;
  brandAccent?: string;
}

export interface PalettePresetDefinition {
  key: Exclude<PalettePresetKey, 'custom'>;
  label: string;
  description: string;
  tokens: PaletteTokens;
}

export interface CustomColorsInput {
  bgCanvas?: string;
  bgSurface?: string;
  bgSubtle?: string;
  textPrimary?: string;
  textSecondary?: string;
  brandPrimary?: string;
  accentGreen?: string;
  accentRed?: string;
}

export interface UserAppearance {
  greetingName: string;
  greetingEnabled: boolean;
  brandIcon: BrandIconKey;
  palettePreset: PalettePresetKey;
  customColors: CustomColorsInput;
  displayFont: string;
  bodyFont: string;
}

export const APPEARANCE_CACHE_KEY = 'hub_appearance_cache_v1';

export const BRAND_ICON_OPTIONS: readonly { key: BrandIconKey; label: string }[] = [
  { key: 'stars', label: 'Estrelas' },
  { key: 'fish', label: 'Peixe' },
  { key: 'leaf', label: 'Folha' },
  { key: 'sun', label: 'Sol' },
  { key: 'heart', label: 'Coração' },
  { key: 'monogram', label: 'Inicial' },
];

export const PALETTE_PRESETS: readonly PalettePresetDefinition[] = [
  {
    key: 'editorial',
    label: 'Editorial Creme & Cobalto',
    description: 'Papel creme quente com azul cobalto editorial',
    tokens: {
      bgCanvas: '#FAF2E3',
      bgSurface: '#FFFBF3',
      bgSubtle: '#F2E7D3',
      border: '#E5D7BF',
      borderStrong: '#D3C1A3',
      textPrimary: '#1E1B18',
      textSecondary: '#5E564E',
      brandPrimary: '#1248C8',
      brandPrimaryHover: '#0D389E',
      brandPrimarySoft: '#E5ECFA',
      accentGreen: '#2F6F4E',
      accentGreenSoft: '#E4F2EA',
      accentRed: '#C82E42',
      accentRedSoft: '#FCE7EA',
      brandAccent: '#F3D778',
    },
  },
  {
    key: 'botanical',
    label: 'Papel & Musgo',
    description: 'Tom papel natural com verde botânico suave',
    tokens: {
      bgCanvas: '#F4F5EE',
      bgSurface: '#FCFDF9',
      bgSubtle: '#E6EAD9',
      border: '#D4DEC5',
      borderStrong: '#BAC8A6',
      textPrimary: '#1C211B',
      textSecondary: '#535E52',
      brandPrimary: '#2F6F4E',
      brandPrimaryHover: '#22533A',
      brandPrimarySoft: '#E2F0E8',
      accentGreen: '#266346',
      accentGreenSoft: '#DEF0E5',
      accentRed: '#B83B48',
      accentRedSoft: '#FBE6E8',
      brandAccent: '#E7D586',
    },
  },
  {
    key: 'berry',
    label: 'Creme & Cereja',
    description: 'Base rosada quente com acento cereja editorial',
    tokens: {
      bgCanvas: '#FBF2F0',
      bgSurface: '#FFFBF9',
      bgSubtle: '#F3E2DF',
      border: '#E6CECA',
      borderStrong: '#D3B2AC',
      textPrimary: '#211A1A',
      textSecondary: '#635453',
      brandPrimary: '#C82E42',
      brandPrimaryHover: '#A02032',
      brandPrimarySoft: '#FCE7EA',
      accentGreen: '#2F6F4E',
      accentGreenSoft: '#E4F2EA',
      accentRed: '#B92539',
      accentRedSoft: '#FADCE1',
      brandAccent: '#F5D68A',
    },
  },
  {
    key: 'royal_butter',
    label: 'Royal & Manteiga',
    description: 'Off-white clássico com azul royal e amarelo manteiga',
    tokens: {
      bgCanvas: '#F6F6F2',
      bgSurface: '#FFFFFF',
      bgSubtle: '#ECECE5',
      border: '#DDDCD2',
      borderStrong: '#C7C5B8',
      textPrimary: '#1C1E26',
      textSecondary: '#5A5E6B',
      brandPrimary: '#17378C',
      brandPrimaryHover: '#10286B',
      brandPrimarySoft: '#E7ECF9',
      accentGreen: '#2A6B4F',
      accentGreenSoft: '#E3F1EA',
      accentRed: '#C23442',
      accentRedSoft: '#FCE8EA',
      brandAccent: '#FCE570',
    },
  },
  {
    key: 'graphite',
    label: 'Grafite Limpo',
    description: 'Minimalismo neutro de alto contraste',
    tokens: {
      bgCanvas: '#F4F4F2',
      bgSurface: '#FFFFFF',
      bgSubtle: '#EAEAE6',
      border: '#DCDCD6',
      borderStrong: '#C4C4BC',
      textPrimary: '#18181B',
      textSecondary: '#52525B',
      brandPrimary: '#27272A',
      brandPrimaryHover: '#18181B',
      brandPrimarySoft: '#E4E4E7',
      accentGreen: '#2F6F4E',
      accentGreenSoft: '#E4F2EA',
      accentRed: '#C82E42',
      accentRedSoft: '#FCE7EA',
      brandAccent: '#E7D88A',
    },
  },
];

export const DEFAULT_APPEARANCE: UserAppearance = {
  greetingName: '',
  greetingEnabled: true,
  brandIcon: 'stars',
  palettePreset: 'editorial',
  customColors: {},
  displayFont: 'Bagel Fat One',
  bodyFont: 'Plus Jakarta Sans',
};

const VALID_ICONS = new Set<BrandIconKey>([
  'stars',
  'fish',
  'leaf',
  'sun',
  'heart',
  'monogram',
]);

const VALID_PALETTES = new Set<PalettePresetKey>([
  'editorial',
  'botanical',
  'berry',
  'royal_butter',
  'graphite',
  'custom',
]);

const SYSTEM_SANS_FALLBACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g)
    .toString(16)
    .padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function normalizeCustomColors(raw: unknown): CustomColorsInput {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: CustomColorsInput = {};
  const keys: (keyof CustomColorsInput)[] = [
    'bgCanvas',
    'bgSurface',
    'bgSubtle',
    'textPrimary',
    'textSecondary',
    'brandPrimary',
    'accentGreen',
    'accentRed',
  ];
  for (const key of keys) {
    const val = obj[key];
    if (isValidHexColor(val)) {
      out[key] = val.trim().toUpperCase();
    }
  }
  return out;
}

export function normalizeAppearance(raw: unknown): UserAppearance {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE };
  const obj = raw as Record<string, unknown>;

  const greetingName =
    typeof obj.greetingName === 'string'
      ? obj.greetingName.trim().slice(0, 40)
      : typeof obj.greeting_name === 'string'
      ? obj.greeting_name.trim().slice(0, 40)
      : DEFAULT_APPEARANCE.greetingName;

  const greetingEnabled =
    typeof obj.greetingEnabled === 'boolean'
      ? obj.greetingEnabled
      : typeof obj.greeting_enabled === 'number'
      ? obj.greeting_enabled === 1
      : typeof obj.greeting_enabled === 'boolean'
      ? obj.greeting_enabled
      : DEFAULT_APPEARANCE.greetingEnabled;

  const rawIcon = (obj.brandIcon ?? obj.brand_icon) as BrandIconKey | undefined;
  const brandIcon: BrandIconKey =
    rawIcon && VALID_ICONS.has(rawIcon) ? rawIcon : DEFAULT_APPEARANCE.brandIcon;

  const rawPalette = (obj.palettePreset ?? obj.palette_preset) as PalettePresetKey | undefined;
  const palettePreset: PalettePresetKey =
    rawPalette && VALID_PALETTES.has(rawPalette)
      ? rawPalette
      : DEFAULT_APPEARANCE.palettePreset;

  let customColorsObj: unknown = obj.customColors;
  if (!customColorsObj && typeof obj.custom_colors_json === 'string') {
    try {
      customColorsObj = JSON.parse(obj.custom_colors_json);
    } catch {
      customColorsObj = {};
    }
  }

  const displayFont = sanitizeGoogleFontName(
    typeof obj.displayFont === 'string'
      ? obj.displayFont
      : typeof obj.display_font === 'string'
      ? obj.display_font
      : DEFAULT_APPEARANCE.displayFont
  );

  const bodyFont = sanitizeGoogleFontName(
    typeof obj.bodyFont === 'string'
      ? obj.bodyFont
      : typeof obj.body_font === 'string'
      ? obj.body_font
      : DEFAULT_APPEARANCE.bodyFont
  );

  return {
    greetingName,
    greetingEnabled,
    brandIcon,
    palettePreset,
    customColors: normalizeCustomColors(customColorsObj),
    displayFont,
    bodyFont,
  };
}

export function resolveEffectivePaletteTokens(appearance: UserAppearance): PaletteTokens {
  const base =
    PALETTE_PRESETS.find((p) => p.key === appearance.palettePreset)?.tokens ??
    PALETTE_PRESETS[0].tokens;

  if (appearance.palettePreset !== 'custom') {
    return base;
  }

  const c = appearance.customColors;
  const bgCanvas = c.bgCanvas ?? base.bgCanvas;
  const bgSurface = c.bgSurface ?? base.bgSurface;
  const bgSubtle = c.bgSubtle ?? mixHex(bgCanvas, '#000000', 0.06);
  const textPrimary = c.textPrimary ?? base.textPrimary;
  const textSecondary = c.textSecondary ?? mixHex(textPrimary, bgCanvas, 0.35);
  const brandPrimary = c.brandPrimary ?? base.brandPrimary;
  const accentGreen = c.accentGreen ?? base.accentGreen;
  const accentRed = c.accentRed ?? base.accentRed;

  return {
    bgCanvas,
    bgSurface,
    bgSubtle,
    border: mixHex(bgCanvas, textPrimary, 0.14),
    borderStrong: mixHex(bgCanvas, textPrimary, 0.24),
    textPrimary,
    textSecondary,
    brandPrimary,
    brandPrimaryHover: mixHex(brandPrimary, '#000000', 0.2),
    brandPrimarySoft: mixHex(brandPrimary, bgSurface, 0.87),
    accentGreen,
    accentGreenSoft: mixHex(accentGreen, bgSurface, 0.86),
    accentRed,
    accentRedSoft: mixHex(accentRed, bgSurface, 0.86),
    brandAccent: base.brandAccent,
  };
}

export function resolveAppearanceCssVars(appearance: UserAppearance): Record<string, string> {
  const t = resolveEffectivePaletteTokens(appearance);
  const sansStack = buildCssFontStack(appearance.bodyFont, SYSTEM_SANS_FALLBACK);
  const displayStack = buildCssFontStack(appearance.displayFont, sansStack);

  const vars: Record<string, string> = {
    '--bg-canvas': t.bgCanvas,
    '--bg-app': t.bgCanvas,
    '--bg-surface': t.bgSurface,
    '--bg-subtle': t.bgSubtle,
    '--bg-surface-subtle': t.bgSubtle,
    '--bg-surface-hover': mixHex(t.bgSubtle, t.textPrimary, 0.06),
    '--border': t.border,
    '--border-subtle': t.border,
    '--border-strong': t.borderStrong,
    '--border-focus': t.brandPrimary,
    '--text-primary': t.textPrimary,
    '--text-secondary': t.textSecondary,
    '--brand-primary': t.brandPrimary,
    '--brand-primary-hover': t.brandPrimaryHover,
    '--brand-primary-soft': t.brandPrimarySoft,
    '--brand-primary-border': mixHex(t.brandPrimary, t.bgSurface, 0.68),
    '--brand-accent-royal': t.brandPrimary,
    '--accent-green': t.accentGreen,
    '--accent-green-soft': t.accentGreenSoft,
    '--accent-green-border': mixHex(t.accentGreen, t.bgSurface, 0.66),
    '--accent-red': t.accentRed,
    '--accent-red-soft': t.accentRedSoft,
    '--accent-red-border': mixHex(t.accentRed, t.bgSurface, 0.68),
    '--font-sans': sansStack,
    '--font-display': displayStack,
    '--font-display-family': displayStack,
  };

  if (t.brandAccent) {
    vars['--brand-accent'] = t.brandAccent;
  }

  return vars;
}
