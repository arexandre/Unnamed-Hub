import type { D1Database, D1PreparedStatement } from '../db/d1';
import { isBarcodeInput, normalizeSearchText, sanitizeCatalogQuery } from './normalize';
import {
  EXERCISE_SEED_TUPLES,
  FOOD_SEED_TUPLES,
  SHOPPING_SEED_TUPLES,
  SKINCARE_SEED_TUPLES,
} from './seedData';

export interface CatalogFoodItem {
  id: string;
  source: 'taco_br' | 'open_food_facts' | 'custom';
  ownerUserId: string | null;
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

export interface CatalogShoppingItem {
  id: string;
  name: string;
  shoppingCategory: 'mercado' | 'limpeza' | 'hortifruti' | 'pets' | 'farmacia' | 'casa';
  defaultUnit: string;
  defaultLocation: 'armario' | 'geladeira' | 'freezer' | 'limpeza' | 'outro';
  defaultOpenShelfLifeDays: number | null;
  isPantryTrackable: boolean;
}

export interface CatalogSkincareItem {
  id: string;
  source: 'curated_br' | 'open_beauty_facts' | 'custom';
  barcode: string | null;
  name: string;
  brand: string;
  category: string;
  bodyZone: 'face' | 'body' | 'face_body' | 'targeted';
  volume: string;
  bottleStyle: 'dropper' | 'pump' | 'tube' | 'jar' | 'spray';
  accentColor: string;
  keyActives: string[];
  intensityLevel: 1 | 2 | 3;
  turns: Array<'day' | 'night'>;
  paoMonths: 3 | 6 | 12;
  waitTimeSeconds: number;
  inciRaw: string;
}

export interface CatalogExerciseItem {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  defaultSlotHint: string;
}

export interface CatalogCounts {
  foods: number;
  shoppingStaples: number;
  skincareProducts: number;
  exercises: number;
}

async function runBatches(db: D1Database, statements: D1PreparedStatement[], chunkSize = 40) {
  for (let i = 0; i < statements.length; i += chunkSize) {
    const chunk = statements.slice(i, i + chunkSize);
    if (chunk.length > 0) {
      await db.batch(chunk);
    }
  }
}

export async function getCatalogCounts(db: D1Database): Promise<CatalogCounts> {
  const [f, s, sk, ex] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS cnt FROM catalog_foods').first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM catalog_shopping_staples').first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM catalog_skincare_products').first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM catalog_exercises').first<{ cnt: number }>(),
  ]);
  return {
    foods: Number(f?.cnt ?? 0),
    shoppingStaples: Number(s?.cnt ?? 0),
    skincareProducts: Number(sk?.cnt ?? 0),
    exercises: Number(ex?.cnt ?? 0),
  };
}

export async function seedCatalogs(db: D1Database): Promise<CatalogCounts> {
  const now = new Date().toISOString();

  const foodStmts = FOOD_SEED_TUPLES.map(
    ([
      id,
      name,
      category,
      kcal,
      protein,
      carbs,
      fat,
      fiber,
      sodiumMg,
      servingLabel,
      servingGrams,
      brand,
    ]) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO catalog_foods
           (id, source, owner_user_id, barcode, name, search_text, brand, category,
            kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g,
            fiber_g_per_100g, sodium_mg_per_100g, serving_label, serving_grams,
            created_at, updated_at)
           VALUES (?, 'taco_br', NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          name,
          normalizeSearchText(`${name} ${brand ?? ''}`),
          brand ?? '',
          category,
          kcal,
          protein,
          carbs,
          fat,
          fiber,
          sodiumMg,
          servingLabel,
          servingGrams,
          now,
          now
        )
  );

  const shoppingStmts = SHOPPING_SEED_TUPLES.map(
    ([id, name, shoppingCategory, defaultUnit, defaultLocation, shelfDays, trackable]) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO catalog_shopping_staples
           (id, name, search_text, shopping_category, default_unit, default_location,
            default_open_shelf_life_days, is_pantry_trackable, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          name,
          normalizeSearchText(name),
          shoppingCategory,
          defaultUnit,
          defaultLocation,
          shelfDays,
          trackable,
          now
        )
  );

  const skincareStmts = SKINCARE_SEED_TUPLES.map(
    ([
      id,
      name,
      brand,
      category,
      bodyZone,
      volume,
      bottleStyle,
      accentColor,
      keyActives,
      intensityLevel,
      turns,
      paoMonths,
      waitTimeSeconds,
    ]) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO catalog_skincare_products
           (id, source, barcode, name, brand, search_text, category, body_zone, volume,
            bottle_style, accent_color, key_actives_json, intensity_level, turns_json,
            pao_months, wait_time_seconds, inci_raw, updated_at)
           VALUES (?, 'curated_br', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)`
        )
        .bind(
          id,
          name,
          brand,
          normalizeSearchText(`${brand} ${name}`),
          category,
          bodyZone,
          volume,
          bottleStyle,
          accentColor,
          JSON.stringify(keyActives),
          intensityLevel,
          JSON.stringify(turns),
          paoMonths,
          waitTimeSeconds,
          now
        )
  );

  const exerciseStmts = EXERCISE_SEED_TUPLES.map(
    ([id, name, muscleGroup, equipment, defaultSlotHint]) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO catalog_exercises
           (id, name, search_text, muscle_group, equipment, default_slot_hint, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(id, name, normalizeSearchText(name), muscleGroup, equipment, defaultSlotHint, now)
  );

  await runBatches(db, foodStmts);
  await runBatches(db, shoppingStmts);
  await runBatches(db, skincareStmts);
  await runBatches(db, exerciseStmts);

  return getCatalogCounts(db);
}

export async function ensureCatalogsSeeded(
  db: D1Database,
  table?: keyof CatalogCounts
): Promise<void> {
  const counts = await getCatalogCounts(db);
  if (table) {
    if (counts[table] === 0) {
      await seedCatalogs(db);
    }
    return;
  }
  if (
    counts.foods === 0 ||
    counts.shoppingStaples === 0 ||
    counts.skincareProducts === 0 ||
    counts.exercises === 0
  ) {
    await seedCatalogs(db);
  }
}

interface DbFoodRow {
  id: string;
  source: 'taco_br' | 'open_food_facts' | 'custom';
  owner_user_id: string | null;
  barcode: string | null;
  name: string;
  brand: string;
  category: string;
  kcal_per_100g: number;
  protein_g_per_100g: number;
  carbs_g_per_100g: number;
  fat_g_per_100g: number;
  fiber_g_per_100g: number;
  sodium_mg_per_100g: number;
  serving_label: string;
  serving_grams: number;
}

function mapFoodRow(row: DbFoodRow): CatalogFoodItem {
  return {
    id: row.id,
    source: row.source,
    ownerUserId: row.owner_user_id,
    barcode: row.barcode,
    name: row.name,
    brand: row.brand,
    category: row.category,
    kcalPer100g: Number(row.kcal_per_100g) || 0,
    proteinGPer100g: Number(row.protein_g_per_100g) || 0,
    carbsGPer100g: Number(row.carbs_g_per_100g) || 0,
    fatGPer100g: Number(row.fat_g_per_100g) || 0,
    fiberGPer100g: Number(row.fiber_g_per_100g) || 0,
    sodiumMgPer100g: Number(row.sodium_mg_per_100g) || 0,
    servingLabel: row.serving_label || '100g',
    servingGrams: Number(row.serving_grams) || 100,
  };
}

export async function searchFoodsCatalog(
  db: D1Database,
  userId: string,
  query: string,
  category = '',
  limit = 20
): Promise<CatalogFoodItem[]> {
  await ensureCatalogsSeeded(db, 'foods');
  const cleaned = sanitizeCatalogQuery(query, 100);
  const cappedLimit = Math.min(Math.max(1, limit), 50);

  if (isBarcodeInput(cleaned)) {
    const res = await db
      .prepare(
        `SELECT * FROM catalog_foods
          WHERE barcode = ? AND (owner_user_id IS NULL OR owner_user_id = ?)
          LIMIT ?`
      )
      .bind(cleaned, userId, cappedLimit)
      .all<DbFoodRow>();
    return (res.results ?? []).map(mapFoodRow);
  }

  const norm = normalizeSearchText(cleaned);
  const params: unknown[] = [userId];
  let where = '(owner_user_id IS NULL OR owner_user_id = ?)';

  if (category) {
    where += ' AND category = ?';
    params.push(category);
  }
  if (norm) {
    where += ' AND search_text LIKE ?';
    params.push(`%${norm}%`);
  }
  params.push(cappedLimit);

  const res = await db
    .prepare(
      `SELECT * FROM catalog_foods
        WHERE ${where}
        ORDER BY CASE WHEN source = 'custom' THEN 0 WHEN source = 'taco_br' THEN 1 ELSE 2 END, name ASC
        LIMIT ?`
    )
    .bind(...params)
    .all<DbFoodRow>();

  return (res.results ?? []).map(mapFoodRow);
}

export async function saveFoodToCatalog(
  db: D1Database,
  userId: string,
  input: {
    id?: string;
    source?: 'open_food_facts' | 'custom';
    barcode?: string | null;
    name: string;
    brand?: string;
    category?: string;
    kcalPer100g: number;
    proteinGPer100g: number;
    carbsGPer100g?: number;
    fatGPer100g?: number;
    fiberGPer100g?: number;
    sodiumMgPer100g?: number;
    servingLabel?: string;
    servingGrams?: number;
  }
): Promise<CatalogFoodItem> {
  const now = new Date().toISOString();
  const source = input.source === 'open_food_facts' ? 'open_food_facts' : 'custom';
  const ownerUserId = source === 'custom' ? userId : null;
  const name = sanitizeCatalogQuery(input.name, 120);
  const brand = sanitizeCatalogQuery(input.brand ?? '', 80);
  const barcode = input.barcode ? sanitizeCatalogQuery(input.barcode, 32) : null;
  const id =
    input.id ||
    (source === 'open_food_facts' && barcode
      ? `off_${barcode}`
      : `food_${crypto.randomUUID().slice(0, 12)}`);

  await db
    .prepare(
      `INSERT INTO catalog_foods
       (id, source, owner_user_id, barcode, name, search_text, brand, category,
        kcal_per_100g, protein_g_per_100g, carbs_g_per_100g, fat_g_per_100g,
        fiber_g_per_100g, sodium_mg_per_100g, serving_label, serving_grams,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         search_text = excluded.search_text,
         brand = excluded.brand,
         kcal_per_100g = excluded.kcal_per_100g,
         protein_g_per_100g = excluded.protein_g_per_100g,
         carbs_g_per_100g = excluded.carbs_g_per_100g,
         fat_g_per_100g = excluded.fat_g_per_100g,
         fiber_g_per_100g = excluded.fiber_g_per_100g,
         sodium_mg_per_100g = excluded.sodium_mg_per_100g,
         serving_label = excluded.serving_label,
         serving_grams = excluded.serving_grams,
         updated_at = excluded.updated_at`
    )
    .bind(
      id,
      source,
      ownerUserId,
      barcode,
      name,
      normalizeSearchText(`${name} ${brand}`),
      brand,
      input.category || 'geral',
      Number(input.kcalPer100g) || 0,
      Number(input.proteinGPer100g) || 0,
      Number(input.carbsGPer100g) || 0,
      Number(input.fatGPer100g) || 0,
      Number(input.fiberGPer100g) || 0,
      Number(input.sodiumMgPer100g) || 0,
      sanitizeCatalogQuery(input.servingLabel || '100g', 60) || '100g',
      Number(input.servingGrams) > 0 ? Number(input.servingGrams) : 100,
      now,
      now
    )
    .run();

  return {
    id,
    source,
    ownerUserId,
    barcode,
    name,
    brand,
    category: input.category || 'geral',
    kcalPer100g: Number(input.kcalPer100g) || 0,
    proteinGPer100g: Number(input.proteinGPer100g) || 0,
    carbsGPer100g: Number(input.carbsGPer100g) || 0,
    fatGPer100g: Number(input.fatGPer100g) || 0,
    fiberGPer100g: Number(input.fiberGPer100g) || 0,
    sodiumMgPer100g: Number(input.sodiumMgPer100g) || 0,
    servingLabel: input.servingLabel || '100g',
    servingGrams: Number(input.servingGrams) > 0 ? Number(input.servingGrams) : 100,
  };
}

interface DbShoppingRow {
  id: string;
  name: string;
  shopping_category: CatalogShoppingItem['shoppingCategory'];
  default_unit: string;
  default_location: CatalogShoppingItem['defaultLocation'];
  default_open_shelf_life_days: number | null;
  is_pantry_trackable: number;
}

export async function searchShoppingCatalog(
  db: D1Database,
  query: string,
  category = '',
  limit = 20
): Promise<CatalogShoppingItem[]> {
  await ensureCatalogsSeeded(db, 'shoppingStaples');
  const norm = normalizeSearchText(sanitizeCatalogQuery(query, 100));
  const cappedLimit = Math.min(Math.max(1, limit), 50);

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (category) {
    clauses.push('shopping_category = ?');
    params.push(category);
  }
  if (norm) {
    clauses.push('search_text LIKE ?');
    params.push(`%${norm}%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(cappedLimit);

  const res = await db
    .prepare(`SELECT * FROM catalog_shopping_staples ${where} ORDER BY name ASC LIMIT ?`)
    .bind(...params)
    .all<DbShoppingRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    shoppingCategory: r.shopping_category,
    defaultUnit: r.default_unit,
    defaultLocation: r.default_location,
    defaultOpenShelfLifeDays:
      r.default_open_shelf_life_days === null ? null : Number(r.default_open_shelf_life_days),
    isPantryTrackable: r.is_pantry_trackable === 1,
  }));
}

interface DbSkincareRow {
  id: string;
  source: CatalogSkincareItem['source'];
  barcode: string | null;
  name: string;
  brand: string;
  category: string;
  body_zone: CatalogSkincareItem['bodyZone'];
  volume: string;
  bottle_style: CatalogSkincareItem['bottleStyle'];
  accent_color: string;
  key_actives_json: string;
  intensity_level: 1 | 2 | 3;
  turns_json: string;
  pao_months: 3 | 6 | 12;
  wait_time_seconds: number;
  inci_raw: string;
}

function parseJsonArray<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function mapSkincareRow(r: DbSkincareRow): CatalogSkincareItem {
  return {
    id: r.id,
    source: r.source,
    barcode: r.barcode,
    name: r.name,
    brand: r.brand,
    category: r.category,
    bodyZone: r.body_zone,
    volume: r.volume,
    bottleStyle: r.bottle_style,
    accentColor: r.accent_color,
    keyActives: parseJsonArray<string>(r.key_actives_json, []),
    intensityLevel: r.intensity_level,
    turns: parseJsonArray<'day' | 'night'>(r.turns_json, ['day', 'night']),
    paoMonths: r.pao_months,
    waitTimeSeconds: Number(r.wait_time_seconds) || 0,
    inciRaw: r.inci_raw || '',
  };
}

export async function searchSkincareCatalog(
  db: D1Database,
  query: string,
  limit = 20
): Promise<CatalogSkincareItem[]> {
  await ensureCatalogsSeeded(db, 'skincareProducts');
  const cleaned = sanitizeCatalogQuery(query, 100);
  const cappedLimit = Math.min(Math.max(1, limit), 50);

  if (isBarcodeInput(cleaned)) {
    const res = await db
      .prepare('SELECT * FROM catalog_skincare_products WHERE barcode = ? LIMIT ?')
      .bind(cleaned, cappedLimit)
      .all<DbSkincareRow>();
    return (res.results ?? []).map(mapSkincareRow);
  }

  const norm = normalizeSearchText(cleaned);
  const res = norm
    ? await db
        .prepare(
          `SELECT * FROM catalog_skincare_products
            WHERE search_text LIKE ?
            ORDER BY CASE WHEN source = 'curated_br' THEN 0 ELSE 1 END, brand ASC, name ASC
            LIMIT ?`
        )
        .bind(`%${norm}%`, cappedLimit)
        .all<DbSkincareRow>()
    : await db
        .prepare(
          `SELECT * FROM catalog_skincare_products
            ORDER BY CASE WHEN source = 'curated_br' THEN 0 ELSE 1 END, brand ASC, name ASC
            LIMIT ?`
        )
        .bind(cappedLimit)
        .all<DbSkincareRow>();

  return (res.results ?? []).map(mapSkincareRow);
}

export async function saveSkincareToCatalog(
  db: D1Database,
  input: {
    id?: string;
    source?: 'open_beauty_facts' | 'custom';
    barcode?: string | null;
    name: string;
    brand?: string;
    category?: string;
    bodyZone?: CatalogSkincareItem['bodyZone'];
    volume?: string;
    bottleStyle?: CatalogSkincareItem['bottleStyle'];
    accentColor?: string;
    keyActives?: string[];
    intensityLevel?: 1 | 2 | 3;
    turns?: Array<'day' | 'night'>;
    paoMonths?: 3 | 6 | 12;
    waitTimeSeconds?: number;
    inciRaw?: string;
  }
): Promise<CatalogSkincareItem> {
  const now = new Date().toISOString();
  const source = input.source === 'open_beauty_facts' ? 'open_beauty_facts' : 'custom';
  const name = sanitizeCatalogQuery(input.name, 120);
  const brand = sanitizeCatalogQuery(input.brand ?? '', 80);
  const barcode = input.barcode ? sanitizeCatalogQuery(input.barcode, 32) : null;
  const id =
    input.id ||
    (source === 'open_beauty_facts' && barcode
      ? `obf_${barcode}`
      : `skin_${crypto.randomUUID().slice(0, 12)}`);

  const keyActives = input.keyActives ?? [];
  const turns = input.turns && input.turns.length > 0 ? input.turns : (['day', 'night'] as Array<'day' | 'night'>);
  const intensityLevel: 1 | 2 | 3 =
    input.intensityLevel === 2 || input.intensityLevel === 3 ? input.intensityLevel : 1;
  const paoMonths: 3 | 6 | 12 =
    input.paoMonths === 3 || input.paoMonths === 6 ? input.paoMonths : 12;
  const bodyZone = input.bodyZone ?? 'face';
  const bottleStyle = input.bottleStyle ?? 'dropper';
  const accentColor = input.accentColor || '#1A3626';
  const volume = sanitizeCatalogQuery(input.volume || '30ml', 30) || '30ml';
  const category = input.category || 'serum';
  const waitTimeSeconds = Number(input.waitTimeSeconds) || 0;
  const inciRaw = sanitizeCatalogQuery(input.inciRaw ?? '', 2000);

  await db
    .prepare(
      `INSERT INTO catalog_skincare_products
       (id, source, barcode, name, brand, search_text, category, body_zone, volume,
        bottle_style, accent_color, key_actives_json, intensity_level, turns_json,
        pao_months, wait_time_seconds, inci_raw, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         brand = excluded.brand,
         search_text = excluded.search_text,
         key_actives_json = excluded.key_actives_json,
         inci_raw = excluded.inci_raw,
         updated_at = excluded.updated_at`
    )
    .bind(
      id,
      source,
      barcode,
      name,
      brand,
      normalizeSearchText(`${brand} ${name}`),
      category,
      bodyZone,
      volume,
      bottleStyle,
      accentColor,
      JSON.stringify(keyActives),
      intensityLevel,
      JSON.stringify(turns),
      paoMonths,
      waitTimeSeconds,
      inciRaw,
      now
    )
    .run();

  return {
    id,
    source,
    barcode,
    name,
    brand,
    category,
    bodyZone,
    volume,
    bottleStyle,
    accentColor,
    keyActives,
    intensityLevel,
    turns,
    paoMonths,
    waitTimeSeconds,
    inciRaw,
  };
}

interface DbExerciseRow {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  default_slot_hint: string;
}

export async function searchExercisesCatalog(
  db: D1Database,
  query: string,
  muscleGroup = '',
  limit = 30
): Promise<CatalogExerciseItem[]> {
  await ensureCatalogsSeeded(db, 'exercises');
  const norm = normalizeSearchText(sanitizeCatalogQuery(query, 100));
  const cappedLimit = Math.min(Math.max(1, limit), 60);

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (muscleGroup) {
    clauses.push('muscle_group = ?');
    params.push(muscleGroup);
  }
  if (norm) {
    clauses.push('search_text LIKE ?');
    params.push(`%${norm}%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(cappedLimit);

  const res = await db
    .prepare(`SELECT * FROM catalog_exercises ${where} ORDER BY name ASC LIMIT ?`)
    .bind(...params)
    .all<DbExerciseRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    muscleGroup: r.muscle_group,
    equipment: r.equipment,
    defaultSlotHint: r.default_slot_hint,
  }));
}
