import { db } from '../db/client.js';

/** Average urban delivery speed, used to turn distance into travel time. */
const AVG_SPEED_KMH = 20;
/** Fixed dispatch/handoff buffer added to every delivery (rider pickup + drop walk). */
const DISPATCH_BUFFER_MINUTES = 5;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function travelMinutes(distanceKm: number): number {
  return (distanceKm / AVG_SPEED_KMH) * 60;
}

/**
 * ETA = prep time (dominated by the slowest dish, since the kitchen cooks the
 * order in parallel) + travel time from the restaurant to the user + a fixed
 * dispatch buffer. See ARCHITECTURE.md for why this formula was chosen.
 */
export function deliveryEtaMinutes(prepMinutes: number, distanceKm: number): number {
  return Math.round(prepMinutes + travelMinutes(distanceKm) + DISPATCH_BUFFER_MINUTES);
}

const cityCenterCache = new Map<string, { lat: number; lng: number }>();

/** City center = centroid of that city's restaurants, used to place eval/demo users without a real address. */
export function cityCenter(city: string): { lat: number; lng: number } {
  const cached = cityCenterCache.get(city);
  if (cached) return cached;
  const row = db
    .prepare('SELECT AVG(lat) AS lat, AVG(lng) AS lng FROM restaurants WHERE city = ?')
    .get(city) as { lat: number | null; lng: number | null } | undefined;
  if (!row || row.lat === null || row.lng === null) {
    throw new Error(`Unknown city: ${city}`);
  }
  const center = { lat: row.lat, lng: row.lng };
  cityCenterCache.set(city, center);
  return center;
}

/** Small deterministic-ish jitter so demo users in the same city aren't all at the exact centroid. */
export function jitter(value: number, spread = 0.03): number {
  return value + (Math.random() - 0.5) * spread;
}
