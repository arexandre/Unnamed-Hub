export interface ShoppingCatalogMatchItem {
  name: string;
  shoppingCategory: string;
  defaultUnit?: string;
}

export interface ParsedQuickShoppingItem {
  name: string;
  category: string;
  quantity: string;
}

const VALID_CATEGORIES = new Set([
  'mercado',
  'limpeza',
  'hortifruti',
  'pets',
  'farmacia',
  'casa',
]);

const KEYWORD_CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'limpeza',
    keywords: [
      'detergente',
      'sabao',
      'sabão',
      'agua sanitaria',
      'água sanitária',
      'desinfetante',
      'amaciante',
      'esponja',
      'alcool',
      'álcool',
      'saco de lixo',
      'lixo',
      'papel higienico',
      'papel higiênico',
      'multiuso',
    ],
  },
  {
    category: 'hortifruti',
    keywords: [
      'banana',
      'maca',
      'maçã',
      'laranja',
      'limao',
      'limão',
      'tomate',
      'cebola',
      'alho',
      'batata',
      'alface',
      'cenoura',
      'brocolis',
      'brócolis',
      'abacate',
      'uva',
      'mamao',
      'mamão',
      'morango',
      'cheiro verde',
    ],
  },
  {
    category: 'pets',
    keywords: ['racao', 'ração', 'areia', 'petisco', 'tapete higienico', 'antipulgas', 'gato', 'cachorro'],
  },
  {
    category: 'farmacia',
    keywords: [
      'dipirona',
      'paracetamol',
      'ibuprofeno',
      'remedio',
      'remédio',
      'curativo',
      'band-aid',
      'algodao',
      'algodão',
      'vitamina',
      'protetor solar',
      'shampoo',
      'sabonete',
      'pasta de dente',
      'creme dental',
    ],
  },
  {
    category: 'casa',
    keywords: ['lampada', 'lâmpada', 'pilha', 'fita', 'cola', 'vela', 'filtro', 'gas', 'gás'],
  },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function inferShoppingCategory(
  name: string,
  catalog: readonly ShoppingCatalogMatchItem[] = []
): string {
  const normName = normalizeText(name);
  if (!normName) return 'mercado';

  // 1) Exact or substring match against catalog_shopping_staples
  for (const entry of catalog) {
    const entryNorm = normalizeText(entry.name);
    if (!entryNorm) continue;
    if (entryNorm === normName || entryNorm.includes(normName) || normName.includes(entryNorm)) {
      if (VALID_CATEGORIES.has(entry.shoppingCategory)) {
        return entry.shoppingCategory;
      }
    }
  }

  // 2) Keyword fallback
  for (const rule of KEYWORD_CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (normName.includes(normalizeText(kw))) {
        return rule.category;
      }
    }
  }

  return 'mercado';
}

/**
 * Parses a single-line shopping input like "leite, ovos, detergente" into structured items,
 * inferring category from the staples catalog (with keyword fallback).
 */
export function parseQuickShoppingInput(
  rawLine: string,
  catalog: readonly ShoppingCatalogMatchItem[] = []
): ParsedQuickShoppingItem[] {
  const rawParts = String(rawLine ?? '')
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const seen = new Set<string>();
  const items: ParsedQuickShoppingItem[] = [];

  for (const part of rawParts) {
    const clean = part.slice(0, 120);
    const key = normalizeText(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    items.push({
      name: clean,
      category: inferShoppingCategory(clean, catalog),
      quantity: '',
    });
  }

  return items;
}

/**
 * Calculates the user's personal share (in cents) to mirror in personal `finance_transactions`.
 */
export function computePersonalMirrorShareCents(input: {
  amountCents: number;
  expenseType: 'collective' | 'individual';
  householdMemberCount: number;
  paidByUserId: string;
  beneficiaryUserId?: string | null;
  currentUserId: string;
}): number {
  const total = Math.max(0, Math.round(input.amountCents || 0));
  if (total <= 0) return 0;

  if (input.expenseType === 'individual') {
    const target = input.beneficiaryUserId || input.paidByUserId;
    return target === input.currentUserId ? total : 0;
  }

  const members = Math.max(1, Math.round(input.householdMemberCount || 1));
  return Math.round(total / members);
}
