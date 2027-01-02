export interface NutritionPer100g {
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  fiberGPer100g: number;
  sodiumMgPer100g: number;
  servingGrams?: number;
}

export interface ComputedNutrition {
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeNutritionForGrams(
  food: NutritionPer100g,
  grams: number
): ComputedNutrition {
  if (!Number.isFinite(grams) || grams <= 0) {
    return {
      grams: 0,
      kcal: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sodiumMg: 0,
    };
  }

  const ratio = grams / 100;
  return {
    grams: round1(grams),
    kcal: Math.round((Number(food.kcalPer100g) || 0) * ratio),
    proteinG: round1((Number(food.proteinGPer100g) || 0) * ratio),
    carbsG: round1((Number(food.carbsGPer100g) || 0) * ratio),
    fatG: round1((Number(food.fatGPer100g) || 0) * ratio),
    fiberG: round1((Number(food.fiberGPer100g) || 0) * ratio),
    sodiumMg: Math.round((Number(food.sodiumMgPer100g) || 0) * ratio),
  };
}

export function computeNutritionForServings(
  food: NutritionPer100g,
  servingsCount: number
): ComputedNutrition {
  if (!Number.isFinite(servingsCount) || servingsCount <= 0) {
    return computeNutritionForGrams(food, 0);
  }
  const servingGrams =
    food.servingGrams && Number.isFinite(food.servingGrams) && food.servingGrams > 0
      ? food.servingGrams
      : 100;
  return computeNutritionForGrams(food, servingsCount * servingGrams);
}
