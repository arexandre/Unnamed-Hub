export function normalizeSearchText(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeCatalogQuery(input: string, maxLen = 100): string {
  return (input ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isBarcodeInput(input: string): boolean {
  const cleaned = (input ?? '').trim();
  return /^\d{8,14}$/.test(cleaned);
}

export function extractIsbnDigits(input: string): string | null {
  const cleaned = (input ?? '').replace(/[-\s]/g, '').trim().toUpperCase();
  if (/^\d{9}[\dX]$/.test(cleaned) || /^\d{13}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}
