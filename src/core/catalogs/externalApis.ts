import type { ActiveIngredientId } from '../avenca/activesCompendium';
import {
  extractIsbnDigits,
  isBarcodeInput,
  normalizeSearchText,
  sanitizeCatalogQuery,
} from './normalize';

const EXTERNAL_USER_AGENT = 'UnnamedHub/1.0 (personal-hub)';
const EXTERNAL_TIMEOUT_MS = 5000;

export interface ExternalFoodResult {
  id: string;
  source: 'open_food_facts';
  barcode: string | null;
  name: string;
  brand: string;
  category: string;
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  fiberGPer100g: number;
  sodiumMgPer100g: number;
  servingLabel: string;
  servingGrams: number;
}

export interface ExternalSkincareResult {
  id: string;
  source: 'open_beauty_facts';
  barcode: string | null;
  name: string;
  brand: string;
  volume: string;
  inciRaw: string;
  suggestedActives: ActiveIngredientId[];
}

export interface ExternalBookResult {
  key: string;
  title: string;
  author: string;
  totalPages: number | null;
  isbn: string | null;
  firstPublishYear: number | null;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = EXTERNAL_TIMEOUT_MS): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': EXTERNAL_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toNum(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

interface OffProductRaw {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  nutriments?: Record<string, unknown>;
}

function normalizeOffFood(raw: OffProductRaw): ExternalFoodResult | null {
  const name = sanitizeCatalogQuery(raw.product_name ?? '', 120);
  if (!name) return null;

  const code = sanitizeCatalogQuery(raw.code ?? '', 32);
  const nut = raw.nutriments ?? {};

  let kcal = toNum(nut['energy-kcal_100g'] ?? nut['energy-kcal_value']);
  if (kcal === 0 && nut['energy_100g'] !== undefined) {
    const kj = toNum(nut['energy_100g']);
    if (kj > 0) kcal = Math.round(kj / 4.184);
  }

  const protein = round1(toNum(nut['proteins_100g']));
  const carbs = round1(toNum(nut['carbohydrates_100g']));
  const fat = round1(toNum(nut['fat_100g']));
  const fiber = round1(toNum(nut['fiber_100g']));

  let sodiumMg = Math.round(toNum(nut['sodium_100g']) * 1000);
  if (sodiumMg === 0 && nut['salt_100g'] !== undefined) {
    sodiumMg = Math.round(toNum(nut['salt_100g']) * 400);
  }

  const rawServingGrams = toNum(raw.serving_quantity);
  const servingGrams = rawServingGrams > 0 ? round1(rawServingGrams) : 100;
  const servingLabel =
    sanitizeCatalogQuery(raw.serving_size ?? '', 60) ||
    (servingGrams !== 100 ? `1 porção (${servingGrams}g)` : '100g');

  return {
    id: code ? `off_${code}` : `off_${normalizeSearchText(name).replace(/\s+/g, '_').slice(0, 40)}`,
    source: 'open_food_facts',
    barcode: code || null,
    name,
    brand: sanitizeCatalogQuery(raw.brands ?? '', 80),
    category: 'geral',
    kcalPer100g: Math.round(kcal),
    proteinGPer100g: protein,
    carbsGPer100g: carbs,
    fatGPer100g: fat,
    fiberGPer100g: fiber,
    sodiumMgPer100g: sodiumMg,
    servingLabel,
    servingGrams,
  };
}

export async function searchOpenFoodFacts(queryOrBarcode: string): Promise<ExternalFoodResult[]> {
  const cleaned = sanitizeCatalogQuery(queryOrBarcode, 100);
  if (!cleaned) return [];

  if (isBarcodeInput(cleaned)) {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
      cleaned
    )}.json?fields=code,product_name,brands,nutriments,serving_quantity,serving_size`;
    const data = await fetchJsonWithTimeout<{ status?: number; product?: OffProductRaw }>(url);
    if (!data || data.status !== 1 || !data.product) return [];
    const normalized = normalizeOffFood({ ...data.product, code: data.product.code ?? cleaned });
    return normalized ? [normalized] : [];
  }

  const url = `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    cleaned
  )}&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,brands,nutriments,serving_quantity,serving_size`;
  const data = await fetchJsonWithTimeout<{ products?: OffProductRaw[] }>(url);
  if (!data?.products || !Array.isArray(data.products)) return [];

  const out: ExternalFoodResult[] = [];
  for (const item of data.products) {
    const normalized = normalizeOffFood(item);
    if (normalized) out.push(normalized);
  }
  return out;
}

const INCI_RULES: ReadonlyArray<{ id: ActiveIngredientId; patterns: readonly string[] }> = [
  {
    id: 'retinol',
    patterns: [
      'RETINOL',
      'RETINAL',
      'RETINALDEHYDE',
      'RETINYL',
      'HYDROXYPINACOLONE RETINOATE',
      'ADAPALENE',
      'TRETINOIN',
    ],
  },
  { id: 'acido_glicolico', patterns: ['GLYCOLIC ACID'] },
  {
    id: 'acido_salicilico',
    patterns: ['SALICYLIC ACID', 'CAPRYLOYL SALICYLIC ACID', 'BETAINE SALICYLATE'],
  },
  { id: 'acido_mandelico', patterns: ['MANDELIC ACID'] },
  { id: 'acido_azelaico', patterns: ['AZELAIC ACID', 'POTASSIUM AZELOYL DIGLYCINATE'] },
  { id: 'acido_latico', patterns: ['LACTIC ACID'] },
  {
    id: 'vitamina_c',
    patterns: [
      'ASCORBIC ACID',
      '3-O-ETHYL ASCORBIC ACID',
      'ASCORBYL GLUCOSIDE',
      'ASCORBYL TETRAISOPALMITATE',
      'SODIUM ASCORBYL PHOSPHATE',
      'MAGNESIUM ASCORBYL PHOSPHATE',
      'TETRAHEXYLDECYL ASCORBATE',
    ],
  },
  { id: 'niacinamida', patterns: ['NIACINAMIDE'] },
  {
    id: 'acido_hialuronico',
    patterns: [
      'SODIUM HYALURONATE',
      'HYALURONIC ACID',
      'HYDROLYZED HYALURONIC ACID',
      'SODIUM ACETYLATED HYALURONATE',
    ],
  },
  {
    id: 'ceramidas',
    patterns: ['CERAMIDE', 'PHYTOSPHINGOSINE'],
  },
  { id: 'pantenol', patterns: ['PANTHENOL', 'DEXPANTHENOL'] },
  {
    id: 'centella_asiatica',
    patterns: ['CENTELLA ASIATICA', 'MADECASSOSIDE', 'ASIATICOSIDE', 'ASIATIC ACID', 'MADECASSIC ACID'],
  },
  {
    id: 'peptideos_matrixyl',
    patterns: [
      'PALMITOYL TRIPEPTIDE',
      'PALMITOYL TETRAPEPTIDE',
      'PALMITOYL PENTAPEPTIDE',
      'ACETYL HEXAPEPTIDE',
      'COPPER TRIPEPTIDE',
      'MATRIXYL',
    ],
  },
  { id: 'benzoila', patterns: ['BENZOYL PEROXIDE'] },
  { id: 'cafeina', patterns: ['CAFFEINE'] },
  {
    id: 'filtros_uv',
    patterns: [
      'ETHYLHEXYL METHOXYCINNAMATE',
      'TITANIUM DIOXIDE',
      'ZINC OXIDE',
      'TINOSORB',
      'BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE',
      'METHYLENE BIS-BENZOTRIAZOLYL TETRAMETHYLBUTYLPHENOL',
      'BUTYL METHOXYDIBENZOYLMETHANE',
      'AVOBENZONE',
      'OCTOCRYLENE',
      'ETHYLHEXYL TRIAZONE',
      'DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE',
      'HOMOSALATE',
      'ENSULIZOLE',
    ],
  },
];

export function mapInciToAvencaActives(inciText: string): ActiveIngredientId[] {
  const upper = (inciText ?? '').toUpperCase();
  if (!upper.trim()) return [];
  const matched: ActiveIngredientId[] = [];
  for (const rule of INCI_RULES) {
    if (rule.patterns.some((pat) => upper.includes(pat))) {
      matched.push(rule.id);
    }
  }
  return matched;
}

interface ObfProductRaw {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
  ingredients_text_pt?: string;
}

function normalizeObfProduct(raw: ObfProductRaw): ExternalSkincareResult | null {
  const name = sanitizeCatalogQuery(raw.product_name ?? '', 120);
  if (!name) return null;
  const code = sanitizeCatalogQuery(raw.code ?? '', 32);
  const inciRaw = sanitizeCatalogQuery(
    raw.ingredients_text_pt || raw.ingredients_text_en || raw.ingredients_text || '',
    2000
  );
  return {
    id: code ? `obf_${code}` : `obf_${normalizeSearchText(name).replace(/\s+/g, '_').slice(0, 40)}`,
    source: 'open_beauty_facts',
    barcode: code || null,
    name,
    brand: sanitizeCatalogQuery(raw.brands ?? '', 80),
    volume: sanitizeCatalogQuery(raw.quantity ?? '', 30) || '30ml',
    inciRaw,
    suggestedActives: mapInciToAvencaActives(inciRaw),
  };
}

export async function searchOpenBeautyFacts(
  queryOrBarcode: string
): Promise<ExternalSkincareResult[]> {
  const cleaned = sanitizeCatalogQuery(queryOrBarcode, 100);
  if (!cleaned) return [];

  if (isBarcodeInput(cleaned)) {
    const url = `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(
      cleaned
    )}.json?fields=code,product_name,brands,quantity,ingredients_text,ingredients_text_en,ingredients_text_pt`;
    const data = await fetchJsonWithTimeout<{ status?: number; product?: ObfProductRaw }>(url);
    if (!data || data.status !== 1 || !data.product) return [];
    const normalized = normalizeObfProduct({ ...data.product, code: data.product.code ?? cleaned });
    return normalized ? [normalized] : [];
  }

  const url = `https://br.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    cleaned
  )}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,brands,quantity,ingredients_text,ingredients_text_en,ingredients_text_pt`;
  const data = await fetchJsonWithTimeout<{ products?: ObfProductRaw[] }>(url);
  if (!data?.products || !Array.isArray(data.products)) return [];

  const out: ExternalSkincareResult[] = [];
  for (const item of data.products) {
    const normalized = normalizeObfProduct(item);
    if (normalized) out.push(normalized);
  }
  return out;
}

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  number_of_pages_median?: number;
  isbn?: string[];
  first_publish_year?: number;
}

export async function searchOpenLibraryBooks(queryOrIsbn: string): Promise<ExternalBookResult[]> {
  const cleaned = sanitizeCatalogQuery(queryOrIsbn, 120);
  if (!cleaned) return [];

  const isbn = extractIsbnDigits(cleaned);
  const param = isbn ? `isbn=${encodeURIComponent(isbn)}` : `q=${encodeURIComponent(cleaned)}`;
  const url = `https://openlibrary.org/search.json?${param}&limit=6&fields=key,title,author_name,number_of_pages_median,isbn,first_publish_year`;

  const data = await fetchJsonWithTimeout<{ docs?: OpenLibraryDoc[] }>(url);
  if (!data?.docs || !Array.isArray(data.docs)) return [];

  const out: ExternalBookResult[] = [];
  for (const doc of data.docs) {
    const title = sanitizeCatalogQuery(doc.title ?? '', 140);
    if (!title) continue;
    const author = sanitizeCatalogQuery(doc.author_name?.[0] ?? '', 100) || 'Autor desconhecido';
    const pages =
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? Math.round(doc.number_of_pages_median)
        : null;
    out.push({
      key: doc.key ?? title,
      title,
      author,
      totalPages: pages,
      isbn: doc.isbn?.[0] ?? isbn ?? null,
      firstPublishYear: typeof doc.first_publish_year === 'number' ? doc.first_publish_year : null,
    });
  }
  return out;
}

export async function pingExternalIntegration(
  target: 'open_meteo' | 'open_food_facts' | 'open_beauty_facts' | 'open_library'
): Promise<{ ok: boolean; latencyMs: number; status: number | null }> {
  const urls: Record<typeof target, string> = {
    open_meteo:
      'https://api.open-meteo.com/v1/forecast?latitude=-23.55&longitude=-46.63&current=temperature_2m',
    open_food_facts:
      'https://world.openfoodfacts.org/api/v2/product/7891000100103.json?fields=code,product_name',
    open_beauty_facts:
      'https://world.openbeautyfacts.org/api/v2/product/3337875597210.json?fields=code,product_name',
    open_library:
      'https://openlibrary.org/search.json?q=dom+casmurro&limit=1&fields=key,title',
  };

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
  try {
    const res = await fetch(urls[target], {
      method: 'GET',
      headers: {
        'User-Agent': EXTERNAL_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    return {
      ok: res.ok,
      latencyMs: Date.now() - startedAt,
      status: res.status,
    };
  } catch {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      status: null,
    };
  } finally {
    clearTimeout(timer);
  }
}
