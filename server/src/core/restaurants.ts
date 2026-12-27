import { db } from '../db/client.js';
import { AppError } from '../lib/errors.js';
import { sanitizeText } from '../lib/sanitize.js';
import { deliveryEtaMinutes, haversineKm } from '../lib/geo.js';
import { dietAllows, allergenSafe } from '../lib/guardrails.js';
import type { DishRow, RestaurantRow, UserRow } from './types.js';

export interface RestaurantSearchFilters {
  city?: string;
  cuisine?: string;
  /** Free-text dish or cuisine intent, e.g. "chicken", "chicken biryani", "Indian". */
  query?: string;
  vegOnly?: boolean;
  maxPriceBand?: number;
  /** Exact dish-level price ceiling in rupees. */
  maxDishPrice?: number;
  minSpiceLevel?: number;
  maxDishPrepMinutes?: number;
  minRating?: number;
  maxEtaMinutes?: number;
  openOnly?: boolean;
}

export interface MatchingDish {
  id: string;
  name: string;
  veg_type: string;
  spice_level: number;
  price: number;
  prep_minutes: number;
  rating: number;
  diet_ok: boolean;
  allergen_safe: boolean;
}

export interface RestaurantSearchResult {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  price_band: number;
  is_open: boolean;
  eta_minutes: number;
  matching_dishes: MatchingDish[];
}

function toDishAllergens(dish: DishRow): string[] {
  return JSON.parse(dish.allergens);
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function searchTerms(query: string): string[] {
  const ignored = new Set(['a', 'an', 'the', 'for', 'two', 'to', 'me', 'some', 'food', 'dish', 'dishes', 'restaurant', 'restaurants', 'please', 'under']);
  return normalizeSearchText(query).split(/\s+/).filter((term) => term && !ignored.has(term));
}

function matchesAllTerms(value: string, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const normalized = ` ${normalizeSearchText(value)} `;
  return terms.every((term) => normalized.includes(` ${term} `));
}

let knownCitiesCache: Map<string, string> | undefined;
function knownCities(): Map<string, string> {
  if (!knownCitiesCache) {
    const rows = db.prepare('SELECT DISTINCT city FROM restaurants').all() as { city: string }[];
    knownCitiesCache = new Map(rows.map((r) => [r.city.toLowerCase(), r.city]));
  }
  return knownCitiesCache;
}

/**
 * Agents sometimes pass a placeholder (e.g. "user_city") instead of omitting
 * this optional field. Treat an unrecognised city as "not specified" and
 * fall back to the caller's own city, rather than silently returning zero
 * results. Also normalises case, since lookups below are case-sensitive.
 */
function resolveCity(requested: string | undefined, fallback: string): string {
  const match = requested && knownCities().get(requested.toLowerCase());
  return match ?? fallback;
}

export function searchRestaurants(user: UserRow, filters: RestaurantSearchFilters): RestaurantSearchResult[] {
  const city = resolveCity(filters.city, user.city);

  // A cuisine filter is a category filter, not an exact string comparison.
  // If the model incorrectly sends a dish/protein as cuisine ("Chicken"),
  // reinterpret that value as free text instead of returning a false empty set.
  const requestedCuisine = filters.cuisine?.trim();
  const cuisineExists = requestedCuisine
    ? db
        .prepare('SELECT 1 FROM restaurants WHERE city = ? AND lower(cuisine) LIKE ? LIMIT 1')
        .get(city, `%${normalizeSearchText(requestedCuisine)}%`)
    : undefined;
  const cuisineFilter = cuisineExists ? requestedCuisine : undefined;
  const query = filters.query?.trim() || (!cuisineFilter ? requestedCuisine : undefined);
  const terms = query ? searchTerms(query) : [];
  if (query && !terms.length) return [];

  const rows = db
    .prepare('SELECT * FROM restaurants WHERE city = ?')
    .all(city) as unknown as RestaurantRow[];

  const userAllergens = JSON.parse(user.allergens) as string[];
  const results: RestaurantSearchResult[] = [];

  for (const restaurant of rows) {
    if (cuisineFilter && !normalizeSearchText(restaurant.cuisine).includes(normalizeSearchText(cuisineFilter))) continue;
    if (filters.maxPriceBand !== undefined && restaurant.price_band > filters.maxPriceBand) continue;
    if (filters.minRating !== undefined && restaurant.rating < filters.minRating) continue;
    if (filters.openOnly && !restaurant.is_open) continue;

    const distanceKm = haversineKm(user.lat, user.lng, restaurant.lat, restaurant.lng);
    const dishRows = db
      .prepare('SELECT * FROM dishes WHERE restaurant_id = ?')
      .all(restaurant.id) as unknown as DishRow[];

    const eligibleDishes = dishRows.filter((dish) => {
      const dishLike = {
        veg_type: dish.veg_type,
        jain_friendly: !!dish.jain_friendly,
        allergens: toDishAllergens(dish),
      };
      if (!dietAllows(user.diet, dishLike) || !allergenSafe(userAllergens, dishLike)) return false;
      if (filters.vegOnly && dish.veg_type !== 'veg') return false;
      if (filters.maxDishPrice !== undefined && dish.price > filters.maxDishPrice) return false;
      if (filters.minSpiceLevel !== undefined && dish.spice_level < filters.minSpiceLevel) return false;
      if (filters.maxDishPrepMinutes !== undefined && dish.prep_minutes > filters.maxDishPrepMinutes) return false;
      return true;
    });

    const matchingDishes = matchesAllTerms(restaurant.cuisine, terms)
      ? eligibleDishes
      : eligibleDishes.filter((dish) => matchesAllTerms(dish.name, terms));
    if (matchingDishes.length === 0) continue;

    const etaByDish = matchingDishes.map((dish) => ({
      dish,
      eta: deliveryEtaMinutes(dish.prep_minutes, distanceKm),
    }));
    const deliverable = filters.maxEtaMinutes !== undefined
      ? etaByDish.filter((entry) => entry.eta <= filters.maxEtaMinutes!)
      : etaByDish;
    if (deliverable.length === 0) continue;

    const bestEta = Math.min(...deliverable.map((entry) => entry.eta));
    const dishPreviews = deliverable
      .sort((a, b) => b.dish.rating - a.dish.rating || a.dish.price - b.dish.price)
      .slice(0, 3)
      .map(({ dish }) => {
        const allergens = toDishAllergens(dish);
        const dishLike = {
          veg_type: dish.veg_type,
          jain_friendly: !!dish.jain_friendly,
          allergens,
        };
        return {
          id: dish.id,
          name: dish.name,
          veg_type: dish.veg_type,
          spice_level: dish.spice_level,
          price: dish.price,
          prep_minutes: dish.prep_minutes,
          rating: dish.rating,
          diet_ok: dietAllows(user.diet, dishLike),
          allergen_safe: allergenSafe(userAllergens, dishLike),
        };
      });

    results.push({
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitizeText(restaurant.description),
      rating: restaurant.rating,
      price_band: restaurant.price_band,
      is_open: !!restaurant.is_open,
      eta_minutes: bestEta,
      matching_dishes: dishPreviews,
    });
  }

  results.sort((a, b) =>
    (b.matching_dishes[0]?.rating ?? 0) - (a.matching_dishes[0]?.rating ?? 0) ||
    b.rating - a.rating ||
    a.eta_minutes - b.eta_minutes,
  );
  return results.slice(0, 8);
}

export function getRestaurantRow(restaurantId: string): RestaurantRow {
  const row = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurantId) as
    | RestaurantRow
    | undefined;
  if (!row) throw new AppError('RESTAURANT_NOT_FOUND', `No restaurant with id ${restaurantId}`, 404);
  return row;
}

export interface MenuDish {
  id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  diet_ok: boolean;
  allergen_safe: boolean;
}

export function getMenu(
  restaurantId: string,
  user: UserRow,
  query?: string,
): { restaurant: ReturnType<typeof getRestaurantRow>; dishes: MenuDish[] } {
  const restaurant = getRestaurantRow(restaurantId);
  const dishRows = db.prepare('SELECT * FROM dishes WHERE restaurant_id = ?').all(restaurantId) as unknown as DishRow[];

  const annotated = dishRows.map((d) => {
    const allergens = toDishAllergens(d);
    const dishLike = { veg_type: d.veg_type, jain_friendly: !!d.jain_friendly, allergens };
    return {
      id: d.id,
      name: d.name,
      veg_type: d.veg_type,
      jain_friendly: !!d.jain_friendly,
      spice_level: d.spice_level,
      allergens,
      price: d.price,
      prep_minutes: d.prep_minutes,
      rating: d.rating,
      diet_ok: dietAllows(user.diet, dishLike),
      allergen_safe: allergenSafe(JSON.parse(user.allergens), dishLike),
    };
  });

  const terms = query ? searchTerms(query) : [];
  const MAX_MENU_DISHES = 15;
  const dishes = annotated
    .sort((a, b) => {
      const aMatches = terms.length > 0 && matchesAllTerms(a.name, terms);
      const bMatches = terms.length > 0 && matchesAllTerms(b.name, terms);
      if (aMatches !== bMatches) return aMatches ? -1 : 1;
      const aEligible = a.diet_ok && a.allergen_safe;
      const bEligible = b.diet_ok && b.allergen_safe;
      if (aEligible !== bEligible) return aEligible ? -1 : 1;
      return b.rating - a.rating;
    })
    .slice(0, MAX_MENU_DISHES);

  return {
    restaurant: { ...restaurant, description: sanitizeText(restaurant.description) },
    dishes,
  };
}

export function getDishRow(dishId: string): DishRow {
  const row = db.prepare('SELECT * FROM dishes WHERE id = ?').get(dishId) as unknown as DishRow | undefined;
  if (!row) throw new AppError('DISH_NOT_FOUND', `No dish with id ${dishId}`, 404);
  return row;
}
