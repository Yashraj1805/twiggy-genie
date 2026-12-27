'use client';

import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from '@/components/AuthScreen';
import { ChatPanel } from '@/components/ChatPanel';
import { CartPanel } from '@/components/CartPanel';
import { OrderTracker } from '@/components/OrderTracker';
import { discover, changeCart, getCart, type Cart, type Venue, getProfile, type Profile } from '@/lib/api';
import { clearToken, getToken, setToken } from '@/lib/session';
import { GenieMark } from '@/components/icons';

export default function Home() {
  const [token, setTokenState] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cartVersion, setCartVersion] = useState(0);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const existing = getToken();
    if (existing) {
      getProfile(existing)
        .then(({ profile }) => {
          setTokenState(existing);
          setProfile(profile);
        })
        .catch(() => clearToken())
        .finally(() => setReady(true));
    } else {
      setReady(true);
    }
  }, []);

  const handleAuth = useCallback((newToken: string) => {
    setToken(newToken);
    setTokenState(newToken);
    getProfile(newToken)
      .then(({ profile }) => setProfile(profile))
      .catch(() => {});
  }, []);

  const handleLogout = useCallback(() => {
    clearToken();
    setTokenState(null);
    setProfile(null);
    setCurrentOrderId(null);
  }, []);

  const bumpCart = useCallback(() => setCartVersion((v) => v + 1), []);

  const [venues, setVenues] = useState<Venue[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    setVenues([]); setCart(null); setOpen(false); setNotice('');
    if (!token) return;
    let active = true;
    discover(token).then(r => { if (active) setVenues(r.restaurants); }).catch(() => {});
    return () => { active = false; };
  }, [token]);
  useEffect(() => {
    if (!token) return;
    let active = true;
    getCart(token).then(r => { if (active) setCart(r.cart); }).catch(() => {
      if (active) setNotice('Cart unavailable. Refresh to check your items.');
    });
    return () => { active = false; };
  }, [token, cartVersion]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function update(action: 'add' | 'remove', id: string) {
    if (!token || saving) return;
    setSaving(true);
    try {
      const result = await changeCart(token, action, id);
      setCart(result.cart);
      setNotice(action === 'add' ? 'Added to cart' : 'Item removed');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Check your cart before retrying.');
    } finally {
      bumpCart();
      setSaving(false);
    }
  }

  if (!ready) return null;

  if (!token) {
    return <AuthScreen onAuth={handleAuth} />;
  }

  return (
    <div className="app-shell">
      <div className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <GenieMark />
          </span>
          Genie
        </div>
        <div className="profile-pill">
          {profile && (
            <span>
              {profile.city} · {profile.diet === 'nonveg' ? 'Non-veg' : profile.diet}
            </span>
          )}
          <button className="logout-btn" disabled={saving} onClick={handleLogout}>
            Log out
          </button>
        </div>
      </div>

      <div className="main-grid">
        <ChatPanel venues={venues} profile={profile} saving={saving} add={id => update('add', id)} token={token} onCartChanged={bumpCart} onOrderPlaced={setCurrentOrderId} />
        {notice && <div role="status" className="toast">{notice}</div>}
        <button className="cart-tab" onClick={() => setOpen(true)}>
          {cart?.items.length ? 'View cart · ₹'+cart.subtotal : 'Cart & orders'} ↑
        </button>
        {open && <button className="shade" aria-label="Close cart" onClick={() => setOpen(false)}/>}
        <div className={'sidebar'+(open ? ' expanded' : '')}>
          <button className="close-cart" onClick={() => setOpen(false)}>Back to chat ↓</button>
          <CartPanel cart={cart} saving={saving} remove={id => update('remove', id)} />
          <OrderTracker token={token} orderId={currentOrderId} />
        </div>
      </div>
    </div>
  );
}
