'use client';

import { useEffect, useState } from 'react';
import { getCart, type Cart } from '@/lib/api';
import { BagIcon } from '@/components/icons';

export function CartPanel({ token, refreshKey }: { token: string; refreshKey: number }) {
  const [cart, setCart] = useState<Cart | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCart(token)
      .then(({ cart }) => {
        if (!cancelled) setCart(cart);
      })
      .catch(() => {
        if (!cancelled) setCart(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, refreshKey]);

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
            <span>Nothing in the cart yet — ask Genie for something to eat.</span>
          </div>
        ) : (
          cart.items.map((item) => (
            <div className="cart-item" key={item.id}>
              <span className="name">
                {item.name} <span className="qty">×{item.qty}</span>
              </span>
              <span className="money">₹{item.line_total}</span>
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
