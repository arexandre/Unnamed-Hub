import {
  evaluatePantryItem,
  normalizePantryName,
  type EvaluatedPantryItem,
  type PantryItemInput,
  type PantryStatus,
} from './pantryEngine';

export interface RecipeInput {
  id: string;
  title: string;
  servings: number;
  prepMinutes: number;
  stepsMd: string;
  tags: string[];
}

export interface RecipeIngredientInput {
  id: string;
  recipeId: string;
  pantryItemId: string | null;
  ingredientName: string;
  quantity: number;
  unit: string;
}

export type IngredientAvailabilityStatus = 'available' | 'partial' | 'missing';

export interface EvaluatedRecipeIngredient extends RecipeIngredientInput {
  requiredQuantity: number;
  matchedPantryItemId: string | null;
  availableQuantity: number;
  pantryStatus: PantryStatus | null;
  status: IngredientAvailabilityStatus;
}

export interface EvaluatedRecipe extends RecipeInput {
  servingsMultiplier: number;
  ingredients: EvaluatedRecipeIngredient[];
  isReady: boolean;
  usesExpiringItem: boolean;
  missingCount: number;
}

export interface PantryCookDeduction {
  pantryItemId: string;
  name: string;
  previousQuantity: number;
  nextQuantity: number;
  minQuantity: number;
  becameLowStock: boolean;
}

function findMatchingPantryItem(
  ing: RecipeIngredientInput,
  pantryList: readonly EvaluatedPantryItem[]
): EvaluatedPantryItem | null {
  if (ing.pantryItemId) {
    const byId = pantryList.find((p) => p.id === ing.pantryItemId);
    if (byId) return byId;
  }
  const norm = normalizePantryName(ing.ingredientName);
  if (!norm) return null;
  return (
    pantryList.find((p) => {
      const pNorm = normalizePantryName(p.name);
      return pNorm === norm || pNorm.includes(norm) || norm.includes(pNorm);
    }) ?? null
  );
}

export function evaluateRecipeReadiness(input: {
  recipe: RecipeInput;
  ingredients: readonly RecipeIngredientInput[];
  pantryItems: readonly PantryItemInput[];
  todayIso: string;
  servingsMultiplier?: number;
}): EvaluatedRecipe {
  const mult =
    typeof input.servingsMultiplier === 'number' && input.servingsMultiplier > 0
      ? input.servingsMultiplier
      : 1;

  const evaluatedPantry = input.pantryItems.map((p) =>
    evaluatePantryItem(p, input.todayIso)
  );

  const evaluatedIngredients: EvaluatedRecipeIngredient[] = input.ingredients.map((ing) => {
    const reqQty = Math.round(ing.quantity * mult * 100) / 100;
    const match = findMatchingPantryItem(ing, evaluatedPantry);
    const availQty = match ? Number(match.quantity) : 0;

    let status: IngredientAvailabilityStatus = 'missing';
    if (availQty >= reqQty && reqQty > 0) {
      status = 'available';
    } else if (availQty > 0) {
      status = 'partial';
    }

    return {
      ...ing,
      requiredQuantity: reqQty,
      matchedPantryItemId: match ? match.id : null,
      availableQuantity: availQty,
      pantryStatus: match ? match.status : null,
      status,
    };
  });

  const missingCount = evaluatedIngredients.filter((i) => i.status !== 'available').length;
  const isReady = evaluatedIngredients.length > 0 && missingCount === 0;
  const usesExpiringItem = evaluatedIngredients.some(
    (i) => i.pantryStatus === 'expired' || i.pantryStatus === 'expiring_soon'
  );

  return {
    ...input.recipe,
    servingsMultiplier: mult,
    ingredients: evaluatedIngredients,
    isReady,
    usesExpiringItem,
    missingCount,
  };
}

export function computeRecipeDeductions(input: {
  ingredients: readonly RecipeIngredientInput[];
  pantryItems: readonly PantryItemInput[];
  todayIso: string;
  servingsMultiplier?: number;
}): PantryCookDeduction[] {
  const mult =
    typeof input.servingsMultiplier === 'number' && input.servingsMultiplier > 0
      ? input.servingsMultiplier
      : 1;

  const evaluatedPantry = input.pantryItems.map((p) =>
    evaluatePantryItem(p, input.todayIso)
  );

  const deductionsById = new Map<string, PantryCookDeduction>();

  for (const ing of input.ingredients) {
    const match = findMatchingPantryItem(ing, evaluatedPantry);
    if (!match) continue;

    const existing = deductionsById.get(match.id);
    const currentQty = existing ? existing.nextQuantity : Number(match.quantity);
    const reqQty = Math.round(ing.quantity * mult * 100) / 100;
    const nextQty = Math.max(0, Math.round((currentQty - reqQty) * 100) / 100);

    deductionsById.set(match.id, {
      pantryItemId: match.id,
      name: match.name,
      previousQuantity: existing ? existing.previousQuantity : Number(match.quantity),
      nextQuantity: nextQty,
      minQuantity: Number(match.minQuantity),
      becameLowStock: nextQty <= Number(match.minQuantity),
    });
  }

  return Array.from(deductionsById.values());
}
