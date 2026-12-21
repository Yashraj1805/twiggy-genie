export type Diet = 'veg' | 'nonveg' | 'jain' | 'eggetarian';

export interface DishLike {
  veg_type: 'veg' | 'nonveg' | 'egg';
  jain_friendly: boolean;
  allergens: string[];
}

/** The budget above which an order needs an explicit, separate user confirmation. */
export const BUDGET_CONFIRMATION_THRESHOLD = 2000;

/**
 * Whether a dish is allowed for a given diet. This is the single source of
 * truth used by both the REST routes and the MCP tools, so the rule can
 * never be bypassed by one surface and not the other.
 */
export function dietAllows(diet: Diet, dish: DishLike): boolean {
  switch (diet) {
    case 'veg':
      return dish.veg_type === 'veg';
    case 'jain':
      return dish.veg_type === 'veg' && dish.jain_friendly;
    case 'eggetarian':
      return dish.veg_type === 'veg' || dish.veg_type === 'egg';
    case 'nonveg':
      return true;
    default:
      return false;
  }
}

/** Whether a dish is safe for a user's declared allergens (no intersection). */
export function allergenSafe(userAllergens: string[], dish: DishLike): boolean {
  if (userAllergens.length === 0) return true;
  const dishSet = new Set(dish.allergens);
  return !userAllergens.some((a) => dishSet.has(a));
}

export function exceedsBudgetThreshold(total: number): boolean {
  return total > BUDGET_CONFIRMATION_THRESHOLD;
}
