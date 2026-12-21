export interface RestaurantRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
}

export interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'nonveg' | 'egg';
  jain_friendly: number;
  spice_level: number;
  allergens: string; // JSON-encoded string[]
  price: number;
  prep_minutes: number;
  rating: number;
}

export type Diet = 'veg' | 'nonveg' | 'jain' | 'eggetarian';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string; // JSON-encoded string[]
  default_budget: number;
  is_eval: number;
  created_at: string;
}

export interface CartRow {
  id: string;
  user_id: string;
  restaurant_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CartItemRow {
  id: string;
  cart_id: string;
  dish_id: string;
  qty: number;
  unit_price: number;
}

export interface ConfirmationRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  items_json: string;
  total: number;
  eta_minutes: number;
  expires_at: string;
  used: number;
  created_at: string;
}

export const ORDER_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number] | 'CANCELLED';

export interface OrderRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  items_json: string;
  total: number;
  status: OrderStatus;
  eta_minutes: number;
  status_history_json: string;
  confirmation_id: string;
  created_at: string;
  updated_at: string;
}

export interface OrderItemSnapshot {
  dish_id: string;
  name: string;
  qty: number;
  unit_price: number;
}
