'use client';

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:4000';

export interface Profile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget: number;
}

export interface CartItem {
  id: string;
  dish_id: string;
  name: string;
  qty: number;
  unit_price: number;
  line_total: number;
}

export interface Cart {
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: CartItem[];
  subtotal: number;
  item_count: number;
}

export interface OrderView {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: string;
  items: { dish_id: string; name: string; qty: number; unit_price: number }[];
  total: number;
  eta_minutes: number;
  status_history: { status: string; at: string }[];
  created_at: string;
}

class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const res = await fetch(`${SERVER_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body?.error?.message ?? res.statusText, body?.error?.code);
  }
  return body as T;
}

export function signup(input: {
  email: string;
  password: string;
  name: string;
  address: string;
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget: number;
}): Promise<{ profile: Profile; token: string }> {
  return request('/api/auth/signup', { method: 'POST', body: JSON.stringify(input) });
}

export function login(email: string, password: string): Promise<{ profile: Profile; token: string }> {
  return request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export function quickStart(profile: {
  diet: string;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ token: string }> {
  return request('/api/eval/token', { method: 'POST', body: JSON.stringify(profile) });
}

export function getProfile(token: string): Promise<{ profile: Profile }> {
  return request('/api/auth/me', {}, token);
}

export function getCart(token: string): Promise<{ cart: Cart }> {
  return request('/api/cart', {}, token);
}

export function getOrder(token: string, orderId: string): Promise<{ order: OrderView }> {
  return request(`/api/orders/${orderId}`, {}, token);
}

export function listOrders(token: string): Promise<{ orders: OrderView[] }> {
  return request('/api/orders', {}, token);
}

export function orderStreamUrl(orderId: string, token: string): string {
  return `${SERVER_URL}/api/orders/${orderId}/stream?token=${encodeURIComponent(token)}`;
}

export { SERVER_URL };

export interface PickDish {
  id: string;
  name: string;
  price: number;
  rating: number;
  veg_type: string;
  spice_level: number;
  diet_ok: boolean;
  allergen_safe: boolean;
}
export interface Venue {
  name: string;
  is_open: boolean;
  matching_dishes: PickDish[];
}
export function discover(token: string) {
  return request<{ restaurants: Venue[] }>('/api/restaurants?open_only=true', {}, token);
}
export function changeCart(token: string, action: 'add' | 'remove', id: string) {
  return request<{ cart: Cart }>(
    action === 'add' ? '/api/cart/items' : '/api/cart/items/' + encodeURIComponent(id),
    action === 'add' ? { method: 'POST', body: JSON.stringify({ dish_id: id, qty: 1 }) } : { method: 'DELETE' },
    token,
  );
}

export type Review =
  | { status: 'needs_confirmation'; total: number; threshold: number }
  | { status: 'ok'; total: number; confirmation_id: string; restaurant_id: string;
      items: OrderView['items']; eta_minutes: number };

export function reviewCart(token: string, acknowledge: boolean) {
  return request<Review>('/api/orders/preview', {
    method: 'POST', body: JSON.stringify({ acknowledge_budget: acknowledge }),
  }, token);
}

export function confirmCart(token: string, confirmation_id: string) {
  return request<{ order: OrderView }>('/api/orders', {
    method: 'POST', body: JSON.stringify({ confirmation_id }),
  }, token);
}
