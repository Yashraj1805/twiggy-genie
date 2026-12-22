import { db } from '../db/client.js';
import { AppError } from '../lib/errors.js';
import { sanitizeText } from '../lib/sanitize.js';
import { deliveryEtaMinutes, haversineKm } from '../lib/geo.js';
import { dietAllows, allergenSafe } from '../lib/guardrails.js';
import type { DishRow, RestaurantRow, UserRow } from './types.js';

export interface RestaurantSearchFilters {
  city?: string;
  cuisine?: string;
  vegOnly?: boolean;
  maxPriceBand?: number;
  minRating?: number;
  maxEtaMinutes?: number;
  openOnly?: boolean;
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
}

function toDishAllergens(dish: DishRow): string[] {
  return JSON.parse(dish.allergens);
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

  const rows = db
    .prepare(
      `SELECT r.*, (SELECT MIN(prep_minutes) FROM dishes d WHERE d.restaurant_id = r.id) AS min_prep
       FROM restaurants r
       WHERE r.city = ?`,
    )
    .all(city) as unknown as (RestaurantRow & { min_prep: number })[];

  const vegRestaurantIds = filters.vegOnly
    ? new Set(
        (
          db
            .prepare(
              `SELECT DISTINCT restaurant_id FROM dishes WHERE veg_type = 'veg' AND restaurant_id IN (
                 SELECT id FROM restaurants WHERE city = ?
               )`,
            )
            .all(city) as { restaurant_id: string }[]
        ).map((r) => r.restaurant_id),
      )
    : undefined;

  const results: RestaurantSearchResult[] = [];
  for (const r of rows) {
    if (filters.cuisine && r.cuisine.toLowerCase() !== filters.cuisine.toLowerCase()) continue;
    if (filters.maxPriceBand !== undefined && r.price_band > filters.maxPriceBand) continue;
    if (filters.minRating !== undefined && r.rating < filters.minRating) continue;
    if (filters.openOnly && !r.is_open) continue;
    if (vegRestaurantIds && !vegRestaurantIds.has(r.id)) continue;

    const distanceKm = haversineKm(user.lat, user.lng, r.lat, r.lng);
    const etaMinutes = deliveryEtaMinutes(r.min_prep, distanceKm);
    if (filters.maxEtaMinutes !== undefined && etaMinutes > filters.maxEtaMinutes) continue;

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: sanitizeText(r.description),
      rating: r.rating,
      price_band: r.price_band,
      is_open: !!r.is_open,
      eta_minutes: etaMinutes,
    });
  }

  results.sort((a, b) => b.rating - a.rating);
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

  // A full menu can run 25+ dishes; returned verbatim to a tool-calling model
  // that carries every past tool result forward as context, that alone can
  // approach a single request's token budget within a couple of turns. Put
  // dishes the caller can actually order first, then cap the list — the
  // agent only needs enough options to make a good pick, not the whole menu.
  const MAX_MENU_DISHES = 15;
  const dishes = annotated
    .sort((a, b) => {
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
