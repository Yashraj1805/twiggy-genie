import { randomUUID } from 'node:crypto';
import { db } from '../db/client.js';
import { AppError } from '../lib/errors.js';
import { deliveryEtaMinutes, haversineKm } from '../lib/geo.js';
import { exceedsBudgetThreshold, BUDGET_CONFIRMATION_THRESHOLD } from '../lib/guardrails.js';
import { viewCart, clearCart } from './cart.js';
import { getRestaurantRow } from './restaurants.js';
import { scheduleProgression } from './simulator.js';
import type { ConfirmationRow, OrderItemSnapshot, OrderRow, UserRow } from './types.js';

const CONFIRMATION_TTL_MINUTES = 5;

export type PreviewResult =
  | {
      status: 'needs_confirmation';
      reason: 'over_budget';
      total: number;
      threshold: number;
    }
  | {
      status: 'ok';
      confirmation_id: string;
      restaurant_id: string;
      total: number;
      eta_minutes: number;
      expires_at: string;
      items: OrderItemSnapshot[];
    };

export function previewOrder(user: UserRow, opts: { acknowledgeBudget?: boolean } = {}): PreviewResult {
  const cart = viewCart(user.id);
  if (!cart.restaurant_id || cart.items.length === 0) {
    throw new AppError('CART_EMPTY', 'Your cart is empty', 400);
  }

  const restaurant = getRestaurantRow(cart.restaurant_id);
  if (!restaurant.is_open) {
    throw new AppError('RESTAURANT_CLOSED', `${restaurant.name} is currently closed`, 409);
  }

  const total = cart.subtotal;
  if (exceedsBudgetThreshold(total) && !opts.acknowledgeBudget) {
    return { status: 'needs_confirmation', reason: 'over_budget', total, threshold: BUDGET_CONFIRMATION_THRESHOLD };
  }

  const maxPrep = Math.max(
    ...cart.items.map((i) => {
      // cart items don't carry prep_minutes directly; look it up once per distinct dish.
      const dish = db.prepare('SELECT prep_minutes FROM dishes WHERE id = ?').get(i.dish_id) as unknown as {
        prep_minutes: number;
      };
      return dish.prep_minutes;
    }),
  );
  const distanceKm = haversineKm(user.lat, user.lng, restaurant.lat, restaurant.lng);
  const etaMinutes = deliveryEtaMinutes(maxPrep, distanceKm);

  const items: OrderItemSnapshot[] = cart.items.map((i) => ({
    dish_id: i.dish_id,
    name: i.name,
    qty: i.qty,
    unit_price: i.unit_price,
  }));

  const id = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MINUTES * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO confirmations (id, user_id, restaurant_id, items_json, total, eta_minutes, expires_at, used, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(id, user.id, restaurant.id, JSON.stringify(items), total, etaMinutes, expiresAt, now.toISOString());

  return {
    status: 'ok',
    confirmation_id: id,
    restaurant_id: restaurant.id,
    total,
    eta_minutes: etaMinutes,
    expires_at: expiresAt,
    items,
  };
}

export interface OrderView {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderRow['status'];
  items: OrderItemSnapshot[];
  total: number;
  eta_minutes: number;
  status_history: { status: string; at: string }[];
  created_at: string;
}

function toOrderView(row: OrderRow): OrderView {
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    restaurant_name: getRestaurantRow(row.restaurant_id).name,
    status: row.status,
    items: JSON.parse(row.items_json),
    total: row.total,
    eta_minutes: row.eta_minutes,
    status_history: JSON.parse(row.status_history_json),
    created_at: row.created_at,
  };
}

/**
 * place_order's only input is a confirmation id. There is no path that lets
 * a caller supply items/total directly, so an order can never be placed
 * without first going through preview_order's guardrail checks.
 */
export function placeOrder(user: UserRow, confirmationId: string): OrderView {
  const confirmation = db
    .prepare('SELECT * FROM confirmations WHERE id = ? AND user_id = ?')
    .get(confirmationId, user.id) as unknown as ConfirmationRow | undefined;

  if (!confirmation) throw new AppError('CONFIRMATION_NOT_FOUND', 'Unknown confirmation id', 404);
  if (confirmation.used) throw new AppError('CONFIRMATION_ALREADY_USED', 'This confirmation was already used', 409);
  if (new Date(confirmation.expires_at).getTime() < Date.now()) {
    throw new AppError('CONFIRMATION_EXPIRED', 'This confirmation has expired, preview the order again', 409);
  }

  const restaurant = getRestaurantRow(confirmation.restaurant_id);
  if (!restaurant.is_open) {
    throw new AppError('RESTAURANT_CLOSED', `${restaurant.name} is currently closed`, 409);
  }

  db.prepare('UPDATE confirmations SET used = 1 WHERE id = ?').run(confirmation.id);

  const id = randomUUID();
  const now = new Date().toISOString();
  const statusHistory = [{ status: 'PLACED', at: now }];

  db.prepare(
    `INSERT INTO orders (id, user_id, restaurant_id, items_json, total, status, eta_minutes, status_history_json, confirmation_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'PLACED', ?, ?, ?, ?, ?)`,
  ).run(
    id,
    user.id,
    confirmation.restaurant_id,
    confirmation.items_json,
    confirmation.total,
    confirmation.eta_minutes,
    JSON.stringify(statusHistory),
    confirmation.id,
    now,
    now,
  );

  clearCart(user.id);
  scheduleProgression(id);

  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as unknown as OrderRow;
  return toOrderView(row);
}

function loadOwnedOrder(userId: string, orderId: string): OrderRow {
  const row = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId) as
    | OrderRow
    | undefined;
  if (!row) throw new AppError('ORDER_NOT_FOUND', `No order with id ${orderId}`, 404);
  return row;
}

export function trackOrder(userId: string, orderId: string): OrderView {
  return toOrderView(loadOwnedOrder(userId, orderId));
}

export function cancelOrder(userId: string, orderId: string): OrderView {
  const row = loadOwnedOrder(userId, orderId);
  if (row.status === 'OUT_FOR_DELIVERY' || row.status === 'DELIVERED' || row.status === 'CANCELLED') {
    throw new AppError(
      'ORDER_NOT_CANCELLABLE',
      `Order is already ${row.status.toLowerCase()} and can no longer be cancelled`,
      409,
    );
  }

  const history = JSON.parse(row.status_history_json) as { status: string; at: string }[];
  history.push({ status: 'CANCELLED', at: new Date().toISOString() });
  db.prepare('UPDATE orders SET status = ?, status_history_json = ?, updated_at = ? WHERE id = ?').run(
    'CANCELLED',
    JSON.stringify(history),
    new Date().toISOString(),
    orderId,
  );

  return toOrderView(db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow);
}

export function listRecentOrders(userId: string, limit = 5): OrderView[] {
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit) as unknown as OrderRow[];
  return rows.map(toOrderView);
}
