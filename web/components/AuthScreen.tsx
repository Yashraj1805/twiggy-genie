'use client';

import { useState } from 'react';
import { login, quickStart, signup } from '@/lib/api';
import { BoltIcon, GenieMark, PulseIcon, ShieldIcon } from '@/components/icons';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const DIETS = ['veg', 'nonveg', 'jain', 'eggetarian'];
const ALLERGEN_OPTIONS = ['peanut', 'tree_nut', 'dairy', 'egg', 'gluten', 'soy', 'shellfish'];

const QUICK_STARTS = [
  { label: 'Veg · no peanuts · Bengaluru', diet: 'veg', allergens: ['peanut'], city: 'Bengaluru' },
  { label: 'Jain · Mumbai', diet: 'jain', allergens: [], city: 'Mumbai' },
  { label: 'Non-veg · no shellfish · Chennai', diet: 'nonveg', allergens: ['shellfish'], city: 'Chennai' },
];

const FEATURES = [
  { icon: BoltIcon, title: 'Visible tool calls', body: 'Every search, cart edit and order step shows up as it happens.' },
  { icon: ShieldIcon, title: 'Guardrailed', body: "Diet, allergens and your ₹2000 budget gate are enforced server-side, not just promised." },
  { icon: PulseIcon, title: 'Live tracking', body: 'Watch your order move from placed to delivered in real time.' },
];

export function AuthScreen({ onAuth }: { onAuth: (token: string) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState(CITIES[0]);
  const [diet, setDiet] = useState(DIETS[0]);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const { token } = await login(email, password);
        onAuth(token);
      } else {
        const { token } = await signup({ email, password, name, address, city, diet, allergens, defaultBudget: budget });
        onAuth(token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickStart(qs: (typeof QUICK_STARTS)[number]) {
    setError(null);
    setLoading(true);
    try {
      const { token } = await quickStart({ diet: qs.diet, allergens: qs.allergens, city: qs.city, budget: 500 });
      onAuth(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start a demo session');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div className="auth-hero-blob" style={{ width: 340, height: 340, top: -80, right: -100 }} />
        <div className="auth-hero-blob" style={{ width: 220, height: 220, bottom: -60, left: -40 }} />

        <div className="auth-hero-mark">
          <GenieMark />
        </div>
        <h1>Order food by just asking.</h1>
        <p className="auth-hero-sub">
          Genie is Twiggy&apos;s ordering agent — it searches restaurants, builds your cart and places the
          order itself, over the same MCP tools any AI assistant can call.
        </p>
        <div className="auth-hero-features">
          {FEATURES.map((f) => (
            <div className="auth-hero-feature" key={f.title}>
              <span className="dot">
                <f.icon />
              </span>
              <span>
                <strong>{f.title}.</strong> {f.body}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="auth-form-wrap">
        <div className="auth-card">
          <div className="auth-form-brand">
            <span className="auth-form-brand-mark">
              <GenieMark />
            </span>
            Genie
          </div>
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your profile'}</h1>
          <p className="sub">
            {mode === 'login'
              ? 'Log in to keep chatting with Genie.'
              : "Diet, allergens, city and budget — Genie uses these on every order so you don't repeat yourself."}
          </p>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label>Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>

            {mode === 'signup' && (
              <>
                <div className="field">
                  <label>Name</label>
                  <input required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="field">
                  <label>Delivery address</label>
                  <input required value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>City</label>
                    <select value={city} onChange={(e) => setCity(e.target.value)}>
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Diet</label>
                    <select value={diet} onChange={(e) => setDiet(e.target.value)}>
                      {DIETS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Allergens to avoid</label>
                  <div className="hint-chips">
                    {ALLERGEN_OPTIONS.map((a) => (
                      <button
                        type="button"
                        key={a}
                        className={`hint-chip${allergens.includes(a) ? ' selected' : ''}`}
                        onClick={() => toggleAllergen(a)}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label>Default budget (₹)</label>
                  <input type="number" min={100} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                </div>
              </>
            )}

            <button className="auth-submit" disabled={loading} type="submit">
              {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>

          <div className="auth-toggle">
            {mode === 'login' ? (
              <>
                New here? <button onClick={() => setMode('signup')}>Create an account</button>
              </>
            ) : (
              <>
                Already have an account? <button onClick={() => setMode('login')}>Log in</button>
              </>
            )}
          </div>

          <div className="auth-demo-divider">
            <div className="auth-demo-label">Or try a demo profile instantly:</div>
            <div className="hint-chips">
              {QUICK_STARTS.map((qs) => (
                <button key={qs.label} type="button" className="hint-chip" onClick={() => handleQuickStart(qs)} disabled={loading}>
                  {qs.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
