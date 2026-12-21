'use client';

import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from '@/components/AuthScreen';
import { ChatPanel } from '@/components/ChatPanel';
import { CartPanel } from '@/components/CartPanel';
import { OrderTracker } from '@/components/OrderTracker';
import { getProfile, type Profile } from '@/lib/api';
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
              {profile.name} · {profile.city} · {profile.diet}
              {profile.allergens.length > 0 ? ` · avoids ${profile.allergens.join(', ')}` : ''}
            </span>
          )}
          <button className="logout-btn" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </div>

      <div className="main-grid">
        <ChatPanel token={token} onCartChanged={bumpCart} onOrderPlaced={setCurrentOrderId} />
        <div className="sidebar">
          <CartPanel token={token} refreshKey={cartVersion} />
          <OrderTracker token={token} orderId={currentOrderId} />
        </div>
      </div>
    </div>
  );
}
