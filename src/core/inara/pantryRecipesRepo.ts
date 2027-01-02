import { createId } from '../id';
import type { D1Database } from '../db/d1';
import { getLogicalDate } from '../time';
import {
  evaluatePantryItem,
  sortEvaluatedPantryItems,
  type EvaluatedPantryItem,
  type PantryItemInput,
  type PantryLocation,
} from './pantryEngine';
import {
  computeRecipeDeductions,
  evaluateRecipeReadiness,
  type EvaluatedRecipe,
  type PantryCookDeduction,
  type RecipeIngredientInput,
  type RecipeInput,
} from './recipesEngine';

const VALID_LOCATIONS = new Set<PantryLocation>([
  'armario',
  'geladeira',
  'freezer',
  'limpeza',
  'outro',
]);

interface PantryRow {
  id: string;
  name: string;
  category: string;
  location: PantryLocation;
  quantity: number;
  unit: string;
  min_quantity: number;
  expires_at: string | null;
  opened_at: string | null;
  open_shelf_life_days: number | null;
  notes: string;
}

function mapPantryRow(r: PantryRow): PantryItemInput {
  return {
    id: r.id,
    name: r.name,
    category: r.category ?? 'despensa',
    location: VALID_LOCATIONS.has(r.location) ? r.location : 'armario',
    quantity: Number(r.quantity ?? 0),
    unit: r.unit ?? 'un',
    minQuantity: Number(r.min_quantity ?? 0),
    expiresAt: r.expires_at ?? null,
    openedAt: r.opened_at ?? null,
    openShelfLifeDays:
      r.open_shelf_life_days !== null && r.open_shelf_life_days !== undefined
        ? Number(r.open_shelf_life_days)
        : null,
    notes: r.notes ?? '',
  };
}

export async function listPantryItems(
  db: D1Database,
  todayIso: string = getLogicalDate(new Date())
): Promise<EvaluatedPantryItem[]> {
  const res = await db
    .prepare(
      `SELECT id, name, category, location, quantity, unit, min_quantity,
              expires_at, opened_at, open_shelf_life_days, notes
         FROM inara_pantry_items
        WHERE deleted_at IS NULL
        ORDER BY name ASC
        LIMIT 300`
    )
    .all<PantryRow>();

  const evaluated = (res.results ?? []).map((r) =>
    evaluatePantryItem(mapPantryRow(r), todayIso)
  );
  return sortEvaluatedPantryItems(evaluated);
}

export async function createPantryItem(
  db: D1Database,
  userId: string,
  input: {
    name: string;
    category?: string;
    location?: PantryLocation;
    quantity?: number;
    unit?: string;
    minQuantity?: number;
    expiresAt?: string | null;
    openedAt?: string | null;
    openShelfLifeDays?: number | null;
    notes?: string;
  }
): Promise<EvaluatedPantryItem> {
  const id = createId('ipn');
  const nowIso = new Date().toISOString();
  const location =
    input.location && VALID_LOCATIONS.has(input.location)
      ? input.location
      : 'armario';

  await db
    .prepare(
      `INSERT INTO inara_pantry_items
         (id, name, category, location, quantity, unit, min_quantity, expires_at, opened_at, open_shelf_life_days, notes, updated_by_user_id, deleted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    )
    .bind(
      id,
      input.name.trim().slice(0, 120),
      (input.category ?? 'despensa').trim().slice(0, 40),
      location,
      Math.max(0, Number(input.quantity ?? 1)),
      (input.unit ?? 'un').trim().slice(0, 20) || 'un',
      Math.max(0, Number(input.minQuantity ?? 0)),
      input.expiresAt || null,
      input.openedAt || null,
      input.openShelfLifeDays ?? null,
      (input.notes ?? '').slice(0, 300),
      userId,
      nowIso,
      nowIso
    )
    .run();

  const items = await listPantryItems(db);
  return items.find((i) => i.id === id)!;
}

export async function updatePantryItem(
  db: D1Database,
  userId: string,
  id: string,
  patch: {
    name?: string;
    category?: string;
    location?: PantryLocation;
    quantity?: number;
    deltaQty?: number;
    unit?: string;
    minQuantity?: number;
    expiresAt?: string | null;
    openedAt?: string | null;
    openShelfLifeDays?: number | null;
    notes?: string;
  }
): Promise<EvaluatedPantryItem | null> {
  const row = await db
    .prepare(
      `SELECT id, name, category, location, quantity, unit, min_quantity,
              expires_at, opened_at, open_shelf_life_days, notes
         FROM inara_pantry_items
        WHERE id = ? AND deleted_at IS NULL`
    )
    .bind(id)
    .first<PantryRow>();

  if (!row) return null;

  const current = mapPantryRow(row);
  let nextQty = current.quantity;
  if (typeof patch.quantity === 'number' && Number.isFinite(patch.quantity)) {
    nextQty = Math.max(0, Math.round(patch.quantity * 100) / 100);
  } else if (typeof patch.deltaQty === 'number' && Number.isFinite(patch.deltaQty)) {
    nextQty = Math.max(0, Math.round((current.quantity + patch.deltaQty) * 100) / 100);
  }

  const nextLoc =
    patch.location && VALID_LOCATIONS.has(patch.location)
      ? patch.location
      : current.location;

  const nowIso = new Date().toISOString();
  await db
    .prepare(
      `UPDATE inara_pantry_items
          SET name = ?,
              category = ?,
              location = ?,
              quantity = ?,
              unit = ?,
              min_quantity = ?,
              expires_at = ?,
              opened_at = ?,
              open_shelf_life_days = ?,
              notes = ?,
              updated_by_user_id = ?,
              updated_at = ?
        WHERE id = ?`
    )
    .bind(
      (patch.name ?? current.name).trim().slice(0, 120),
      (patch.category ?? current.category).trim().slice(0, 40),
      nextLoc,
      nextQty,
      (patch.unit ?? current.unit).trim().slice(0, 20) || 'un',
      patch.minQuantity !== undefined ? Math.max(0, Number(patch.minQuantity)) : current.minQuantity,
      patch.expiresAt !== undefined ? patch.expiresAt : current.expiresAt,
      patch.openedAt !== undefined ? patch.openedAt : current.openedAt,
      patch.openShelfLifeDays !== undefined ? patch.openShelfLifeDays : current.openShelfLifeDays,
      (patch.notes ?? current.notes ?? '').slice(0, 300),
      userId,
      nowIso,
      id
    )
    .run();

  const items = await listPantryItems(db);
  return items.find((i) => i.id === id) ?? null;
}

export async function softDeletePantryItem(db: D1Database, id: string): Promise<boolean> {
  const res = await db
    .prepare(`UPDATE inara_pantry_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`)
    .bind(new Date().toISOString(), new Date().toISOString(), id)
    .run();
  return Number(res.meta?.changes ?? 0) > 0;
}

export async function addItemsToShoppingNoDuplicate(
  db: D1Database,
  userId: string,
  items: Array<{ name: string; category?: string; quantity?: string; urgency?: 'Alta' | 'Normal' | 'Baixa' }>
): Promise<{ addedNames: string[]; skippedNames: string[] }> {
  const pendingRows = await db
    .prepare(`SELECT name FROM inara_shopping_items WHERE is_checked = 0`)
    .all<{ name: string }>();

  const existingSet = new Set(
    (pendingRows.results ?? []).map((r) => r.name.trim().toLowerCase())
  );

  const nowIso = new Date().toISOString();
  const addedNames: string[] = [];
  const skippedNames: string[] = [];

  for (const item of items) {
    const cleanName = item.name.trim().slice(0, 120);
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (existingSet.has(key)) {
      skippedNames.push(cleanName);
      continue;
    }
    existingSet.add(key);

    const id = createId('ish');
    const cat = ['mercado', 'limpeza', 'hortifruti', 'pets', 'farmacia', 'casa'].includes(
      item.category || ''
    )
      ? item.category!
      : 'mercado';
    const urgency = item.urgency ?? 'Normal';

    await db.batch([
      db
        .prepare(
          `INSERT INTO inara_shopping_items
             (id, name, category, quantity, is_checked, is_recurring, added_by_user_id, updated_at, created_at)
           VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?)`
        )
        .bind(id, cleanName, cat, (item.quantity ?? '').slice(0, 40), userId, nowIso, nowIso),
      db
        .prepare(
          `INSERT INTO inara_shopping_meta (item_id, urgency, estimated_price_cents, notes, updated_at)
           VALUES (?, ?, 0, '', ?)`
        )
        .bind(id, urgency, nowIso),
    ]);
    addedNames.push(cleanName);
  }

  return { addedNames, skippedNames };
}

export async function listEvaluatedRecipes(
  db: D1Database,
  todayIso: string = getLogicalDate(new Date()),
  servingsMultiplier = 1
): Promise<EvaluatedRecipe[]> {
  const [recipesRes, ingRes, pantry] = await Promise.all([
    db
      .prepare(
        `SELECT id, title, servings, prep_minutes, steps_md, tags_json
           FROM inara_recipes
          WHERE deleted_at IS NULL
          ORDER BY title ASC
          LIMIT 150`
      )
      .all<{
        id: string;
        title: string;
        servings: number;
        prep_minutes: number;
        steps_md: string;
        tags_json: string;
      }>(),
    db
      .prepare(
        `SELECT id, recipe_id, pantry_item_id, ingredient_name, quantity, unit
           FROM inara_recipe_ingredients`
      )
      .all<{
        id: string;
        recipe_id: string;
        pantry_item_id: string | null;
        ingredient_name: string;
        quantity: number;
        unit: string;
      }>(),
    listPantryItems(db, todayIso),
  ]);

  const ingByRecipe = new Map<string, RecipeIngredientInput[]>();
  for (const r of ingRes.results ?? []) {
    const arr = ingByRecipe.get(r.recipe_id) ?? [];
    arr.push({
      id: r.id,
      recipeId: r.recipe_id,
      pantryItemId: r.pantry_item_id ?? null,
      ingredientName: r.ingredient_name,
      quantity: Number(r.quantity ?? 1),
      unit: r.unit ?? 'un',
    });
    ingByRecipe.set(r.recipe_id, arr);
  }

  return (recipesRes.results ?? []).map((rec) => {
    let tags: string[] = [];
    try {
      const parsed = JSON.parse(rec.tags_json);
      if (Array.isArray(parsed)) tags = parsed.map(String);
    } catch {
      tags = [];
    }
    const recipeInput: RecipeInput = {
      id: rec.id,
      title: rec.title,
      servings: Number(rec.servings ?? 2),
      prepMinutes: Number(rec.prep_minutes ?? 20),
      stepsMd: rec.steps_md ?? '',
      tags,
    };
    return evaluateRecipeReadiness({
      recipe: recipeInput,
      ingredients: ingByRecipe.get(rec.id) ?? [],
      pantryItems: pantry,
      todayIso,
      servingsMultiplier,
    });
  });
}

export async function createRecipeWithIngredients(
  db: D1Database,
  userId: string,
  input: {
    title: string;
    servings?: number;
    prepMinutes?: number;
    stepsMd?: string;
    tags?: string[];
    ingredients: Array<{
      pantryItemId?: string | null;
      ingredientName: string;
      quantity: number;
      unit?: string;
    }>;
  }
): Promise<string> {
  const id = createId('irc');
  const nowIso = new Date().toISOString();

  const stmts = [
    db
      .prepare(
        `INSERT INTO inara_recipes
           (id, title, servings, prep_minutes, steps_md, tags_json, created_by_user_id, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      )
      .bind(
        id,
        input.title.trim().slice(0, 140),
        Math.max(1, Math.round(Number(input.servings ?? 2))),
        Math.max(1, Math.round(Number(input.prepMinutes ?? 20))),
        (input.stepsMd ?? '').slice(0, 4000),
        JSON.stringify(input.tags ?? []),
        userId,
        nowIso,
        nowIso
      ),
    ...input.ingredients
      .filter((ing) => ing.ingredientName.trim())
      .map((ing) =>
        db
          .prepare(
            `INSERT INTO inara_recipe_ingredients
               (id, recipe_id, pantry_item_id, ingredient_name, quantity, unit)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(
            createId('iri'),
            id,
            ing.pantryItemId || null,
            ing.ingredientName.trim().slice(0, 120),
            Math.max(0.01, Number(ing.quantity ?? 1)),
            (ing.unit ?? 'un').trim().slice(0, 20) || 'un'
          )
      ),
  ];

  await db.batch(stmts);
  return id;
}

export async function cookRecipeTransactional(
  db: D1Database,
  userId: string,
  recipeId: string,
  servingsMultiplier = 1,
  todayIso: string = getLogicalDate(new Date())
): Promise<{
  ok: boolean;
  deductions: PantryCookDeduction[];
  lowStockItems: PantryCookDeduction[];
}> {
  const [ingRes, pantry] = await Promise.all([
    db
      .prepare(
        `SELECT id, recipe_id, pantry_item_id, ingredient_name, quantity, unit
           FROM inara_recipe_ingredients
          WHERE recipe_id = ?`
      )
      .bind(recipeId)
      .all<{
        id: string;
        recipe_id: string;
        pantry_item_id: string | null;
        ingredient_name: string;
        quantity: number;
        unit: string;
      }>(),
    listPantryItems(db, todayIso),
  ]);

  const ingredients: RecipeIngredientInput[] = (ingRes.results ?? []).map((r) => ({
    id: r.id,
    recipeId: r.recipe_id,
    pantryItemId: r.pantry_item_id ?? null,
    ingredientName: r.ingredient_name,
    quantity: Number(r.quantity ?? 1),
    unit: r.unit ?? 'un',
  }));

  const deductions = computeRecipeDeductions({
    ingredients,
    pantryItems: pantry,
    todayIso,
    servingsMultiplier,
  });

  if (deductions.length > 0) {
    const nowIso = new Date().toISOString();
    await db.batch(
      deductions.map((d) =>
        db
          .prepare(
            `UPDATE inara_pantry_items
                SET quantity = ?, updated_by_user_id = ?, updated_at = ?
              WHERE id = ? AND deleted_at IS NULL`
          )
          .bind(d.nextQuantity, userId, nowIso, d.pantryItemId)
      )
    );
  }

  return {
    ok: true,
    deductions,
    lowStockItems: deductions.filter((d) => d.becameLowStock),
  };
}
