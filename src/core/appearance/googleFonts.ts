export const SYSTEM_FONT_VALUE = 'Sistema';

export const DISPLAY_FONT_OPTIONS: readonly string[] = [
  'Bagel Fat One',
  'DynaPuff',
  'Fraunces',
  'Bricolage Grotesque',
  'Shrikhand',
  'Modak',
  SYSTEM_FONT_VALUE,
];

export const BODY_FONT_OPTIONS: readonly string[] = [
  'Plus Jakarta Sans',
  'Gabarito',
  'DM Sans',
  'Inter',
  'Instrument Sans',
  'Atkinson Hyperlegible',
  SYSTEM_FONT_VALUE,
];

const KNOWN_WEIGHT_SPECS: Record<string, string> = {
  'Plus Jakarta Sans': 'wght@400;500;600;700',
  Gabarito: 'wght@400;500;600;700',
  'DM Sans': 'wght@400;500;600;700',
  Inter: 'wght@400;500;600;700',
  'Instrument Sans': 'wght@400;500;600;700',
  'Atkinson Hyperlegible': 'wght@400;700',
};

export function sanitizeGoogleFontName(raw: string): string {
  if (typeof raw !== 'string') return SYSTEM_FONT_VALUE;
  const cleaned = raw
    .replace(/[^a-zA-Z0-9 -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);

  if (!cleaned) return SYSTEM_FONT_VALUE;
  if (cleaned.toLowerCase() === 'sistema' || cleaned.toLowerCase() === 'system') {
    return SYSTEM_FONT_VALUE;
  }
  return cleaned;
}

function encodeGoogleFontFamilyParam(fontName: string): string {
  const encoded = fontName.replace(/ /g, '+');
  const weightSpec = KNOWN_WEIGHT_SPECS[fontName];
  return weightSpec ? `family=${encoded}:${weightSpec}` : `family=${encoded}`;
}

export function buildGoogleFontsCssUrl(
  displayFont: string,
  bodyFont: string
): string | null {
  const cleanDisplay = sanitizeGoogleFontName(displayFont);
  const cleanBody = sanitizeGoogleFontName(bodyFont);

  const uniqueFonts = new Map<string, string>();

  if (cleanDisplay !== SYSTEM_FONT_VALUE) {
    uniqueFonts.set(cleanDisplay.toLowerCase(), cleanDisplay);
  }
  if (cleanBody !== SYSTEM_FONT_VALUE) {
    uniqueFonts.set(cleanBody.toLowerCase(), cleanBody);
  }

  if (uniqueFonts.size === 0) {
    return null;
  }

  const params = Array.from(uniqueFonts.values()).map(encodeGoogleFontFamilyParam);
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}

export function buildCssFontStack(
  fontName: string,
  fallback: string
): string {
  const clean = sanitizeGoogleFontName(fontName);
  if (clean === SYSTEM_FONT_VALUE) {
    return fallback;
  }
  return `"${clean}", ${fallback}`;
}

export function getSaoPauloHour(now: Date = new Date()): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const parsed = Number(hourStr);
  if (!Number.isFinite(parsed)) return 12;
  return parsed === 24 ? 0 : parsed;
}

export function getTimeOfDayGreeting(
  now: Date = new Date(),
  hourOverride?: number
): 'Bom dia' | 'Boa tarde' | 'Boa noite' {
  const hour = hourOverride !== undefined ? hourOverride : getSaoPauloHour(now);
  if (hour >= 5 && hour <= 11) return 'Bom dia';
  if (hour >= 12 && hour <= 17) return 'Boa tarde';
  return 'Boa noite';
}

export function formatDynamicGreeting(input: {
  displayName?: string;
  greetingName?: string;
  greetingEnabled: boolean;
  now?: Date;
  hourOverride?: number;
}): string | null {
  if (!input.greetingEnabled) return null;
  const salutation = getTimeOfDayGreeting(input.now, input.hourOverride);
  const customName = (input.greetingName ?? '').trim();
  const firstName = (input.displayName ?? '').trim().split(/\s+/)[0] ?? '';
  const targetName = customName || firstName;
  return targetName ? `${salutation}, ${targetName}` : salutation;
}
