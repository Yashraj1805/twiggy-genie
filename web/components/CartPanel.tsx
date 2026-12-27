'use client';

import type { Cart } from '@/lib/api';
import { BagIcon } from '@/components/icons';

export function CartPanel({ cart, saving, remove }: {
  cart: Cart | null; saving: boolean; remove: (id: string) => void;
}) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span>Cart</span>
        {cart?.restaurant_name && <span className="panel-header-sub">{cart.restaurant_name}</span>}
      </div>
      <div className="cart-body">
        {!cart || cart.items.length === 0 ? (
          <div className="cart-empty">
            <BagIcon />
            <span>Tap + Add on a dish to start your cart.</span>
          </div>
        ) : (
          cart.items.map((item) => (
            <div className="cart-item" key={item.id}>
              <span className="name">
                {item.name} <span className="qty">×{item.qty}</span>
              </span>
              <span className="money">₹{item.line_total}</span>
              <button className="remove" disabled={saving} aria-label={'Remove '+item.name} onClick={() => remove(item.id)}>×</button>
            </div>
          ))
        )}
      </div>
      {cart && cart.items.length > 0 && (
        <div className="cart-footer">
          <span>Subtotal</span>
          <span className="money">₹{cart.subtotal}</span>
        </div>
      )}
    </div>
  );
}
