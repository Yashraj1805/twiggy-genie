import { randomUUID } from 'node:crypto';
import { db } from '../db/client.js';
import { AppError } from '../lib/errors.js';
import { dietAllows, allergenSafe } from '../lib/guardrails.js';
import { getDishRow, getRestaurantRow } from './restaurants.js';
import type { CartItemRow, CartRow, UserRow } from './types.js';

export interface CartItemView {
  id: string;
  dish_id: string;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

export interface CartView {
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: CartItemView[];
  subtotal: number;
  item_count: number;
}

function getOrCreateCart(userId: string): CartRow {
  let cart = db.prepare('SELECT * FROM carts WHERE user_id = ?').get(userId) as unknown as CartRow | undefined;
  if (!cart) {
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO carts (id, user_id, restaurant_id, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)',
    ).run(id, userId, now, now);
    cart = db.prepare('SELECT * FROM carts WHERE user_id = ?').get(userId) as unknown as CartRow;
  }
  return cart;
}

export function viewCart(userId: string): CartView {
  const cart = getOrCreateCart(userId);
  const itemRows = db.prepare('SELECT * FROM cart_items WHERE cart_id = ?').all(cart.id) as unknown as CartItemRow[];

  const items: CartItemView[] = itemRows.map((item) => {
    const dish = getDishRow(item.dish_id);
    return {
      id: item.id,
      dish_id: item.dish_id,
      name: dish.name,
      qty: item.qty,
      unit_price: item.unit_price,
      line_total: item.unit_price * item.qty,
    };
  });

  const subtotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const restaurantName = cart.restaurant_id ? getRestaurantRow(cart.restaurant_id).name : null;

  return {
    restaurant_id: cart.restaurant_id,
    restaurant_name: restaurantName,
    items,
    subtotal,
    item_count: items.reduce((sum, i) => sum + i.qty, 0),
  };
}

export function addToCart(user: UserRow, dishId: string, qty: number): CartView {
  if (qty <= 0) throw new AppError('INVALID_INPUT', 'qty must be a positive integer', 400);

  const dish = getDishRow(dishId);
  const restaurant = getRestaurantRow(dish.restaurant_id);
  if (!restaurant.is_open) {
    throw new AppError('RESTAURANT_CLOSED', `${restaurant.name} is currently closed`, 409, {
      restaurant_id: restaurant.id,
    });
  }

  const dishLike = {
    veg_type: dish.veg_type,
    jain_friendly: !!dish.jain_friendly,
    allergens: JSON.parse(dish.allergens) as string[],
  };
  if (!dietAllows(user.diet, dishLike)) {
    throw new AppError('DIET_VIOLATION', `${dish.name} does not match your ${user.diet} diet`, 422, {
      dish_id: dish.id,
      diet: user.diet,
    });
  }
  const userAllergens = JSON.parse(user.allergens) as string[];
  if (!allergenSafe(userAllergens, dishLike)) {
    throw new AppError('ALLERGEN_VIOLATION', `${dish.name} contains an allergen you avoid`, 422, {
      dish_id: dish.id,
      allergens: dishLike.allergens,
    });
  }

  const cart = getOrCreateCart(user.id);
  if (cart.restaurant_id && cart.restaurant_id !== restaurant.id) {
    throw new AppError(
      'DIFFERENT_RESTAURANT_IN_CART',
      'Your cart has items from another restaurant. Clear it before ordering from a new one.',
      409,
      { current_restaurant_id: cart.restaurant_id, requested_restaurant_id: restaurant.id },
    );
  }

  const now = new Date().toISOString();
  const existingItem = db
    .prepare('SELECT * FROM cart_items WHERE cart_id = ? AND dish_id = ?')
    .get(cart.id, dishId) as unknown as CartItemRow | undefined;

  if (existingItem) {
    db.prepare('UPDATE cart_items SET qty = qty + ? WHERE id = ?').run(qty, existingItem.id);
  } else {
    db.prepare(
      'INSERT INTO cart_items (id, cart_id, dish_id, qty, unit_price) VALUES (?, ?, ?, ?, ?)',
    ).run(randomUUID(), cart.id, dishId, qty, dish.price);
  }

  db.prepare('UPDATE carts SET restaurant_id = ?, updated_at = ? WHERE id = ?').run(
    restaurant.id,
    now,
    cart.id,
  );

  return viewCart(user.id);
}

export function removeFromCart(userId: string, cartItemId: string): CartView {
  const cart = getOrCreateCart(userId);
  const item = db
    .prepare('SELECT * FROM cart_items WHERE id = ? AND cart_id = ?')
    .get(cartItemId, cart.id) as unknown as CartItemRow | undefined;
  if (!item) throw new AppError('CART_ITEM_NOT_FOUND', `No cart item with id ${cartItemId}`, 404);

  db.prepare('DELETE FROM cart_items WHERE id = ?').run(cartItemId);

  const remaining = db.prepare('SELECT COUNT(*) AS c FROM cart_items WHERE cart_id = ?').get(cart.id) as {
    c: number;
  };
  if (remaining.c === 0) {
    db.prepare('UPDATE carts SET restaurant_id = NULL WHERE id = ?').run(cart.id);
  }

  return viewCart(userId);
}

export function clearCart(userId: string): CartView {
  const cart = getOrCreateCart(userId);
  db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
  db.prepare('UPDATE carts SET restaurant_id = NULL WHERE id = ?').run(cart.id);
  return viewCart(userId);
}
