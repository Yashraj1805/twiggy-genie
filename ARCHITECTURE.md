# Architecture

## Diagram

```
┌─────────────────────┐        bearer JWT        ┌──────────────────────────────────────────┐
│   Browser (Genie)   │ ───────────────────────▶ │  Next.js (web/) — Vercel                  │
│  AuthScreen          │                          │  ┌──────────────────────────────────────┐ │
│  ChatPanel (useChat) │ ◀─── UI-message SSE ──── │  │ app/api/chat/route.ts                 │ │
│  CartPanel           │                          │  │  streamText(groq(MODEL), tools, ...)  │ │
│  OrderTracker (SSE)  │                          │  │  createMCPClient({transport:http})     │ │
└─────────────────────┘                          │  └───────────────┬────────────────────────┘ │
         ▲  ▲                                     └──────────────────┼──────────────────────────┘
         │  │ GET /api/orders/:id/stream (SSE, ?token=)               │ bearer JWT
         │  └─────────────────────────────────────────┐               │
         │ REST (profile/cart/orders)                 │               ▼
         │                                   ┌─────────────────────────────────────────┐
         └──────────────────────────────────▶│  Express (server/) — Railway             │
                                              │  ┌─────────────┐  ┌───────────────────┐  │
                                              │  │ REST routes │  │ POST /mcp          │  │
                                              │  │ /api/auth   │  │ (stateless, one    │  │
                                              │  │ /api/eval   │  │  McpServer per     │  │
                                              │  │ /api/*      │  │  request, 8 tools) │  │
                                              │  └──────┬──────┘  └─────────┬──────────┘  │
                                              │         └─────────┬─────────┘             │
                                              │                   ▼                       │
                                              │          core/* (guardrails, single       │
                                              │          source of truth for both          │
                                              │          surfaces)                        │
                                              │                   │                       │
                                              │                   ▼                       │
                                              │        SQLite (node:sqlite), WAL mode      │
                                              │        seeded from dataset/*.json          │
                                              └─────────────────────────────────────────────┘
```

Two deploy targets, on purpose: **Vercel** (serverless, great DX, free) for the stateless Next.js frontend,
and **Railway** (a persistent process with a real disk) for the server, because the server owns a literal
SQLite file — a serverless function's ephemeral filesystem would silently lose or fragment that file across
invocations.

## Data model

```
restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
dishes (id, restaurant_id→restaurants, name, veg_type, jain_friendly, spice_level,
        allergens[json], price, prep_minutes, rating)
users (id, email, password_hash, name, address, city, lat, lng, diet, allergens[json],
       default_budget, is_eval, created_at)
carts (id, user_id→users [unique: one cart per user], restaurant_id, created_at, updated_at)
cart_items (id, cart_id→carts, dish_id→dishes, qty, unit_price)
confirmations (id, user_id→users, restaurant_id, items_json [snapshot], total, eta_minutes,
               expires_at, used, created_at)
orders (id, user_id→users, restaurant_id, items_json [snapshot], total, status,
        eta_minutes, status_history_json, confirmation_id, created_at, updated_at)
```

`items_json` on both `confirmations` and `orders` is a frozen snapshot taken at preview time — orders are
never recomputed from live cart state, so a later menu/price change can't retroactively alter a placed order.

## Key trade-offs and why

**SQLite via `node:sqlite`, not Postgres/`better-sqlite3`.** The brief's scale (120 restaurants, 3000 dishes,
a handful of concurrent demo users) doesn't need a managed database, and `node:sqlite`'s `DatabaseSync` is
built into Node 22+ — no native compilation step, which matters when the deploy target's build environment
is unknown in advance. The cost is that it only works inside one process with a real disk, which drove the
Railway-for-backend choice above.

**MCP server is stateless per request**, not session-based. Each `POST /mcp` call builds a fresh `McpServer`
+ `StreamableHTTPServerTransport({sessionIdGenerator: undefined})` scoped to that request's bearer-token
user, handles it, and tears both down on response close. This avoids holding per-session MCP state across
serverless-style request boundaries and keeps every tool call auth-scoped to exactly the user whose token
signed it — there's no session identifier that could be reused or confused across users.

**Confirmation-id pattern for `place_order`**, instead of trusting whatever items/total the model passes.
`preview_order` is the only place that computes a total and mints a short-lived (5 minute) `confirmation_id`
tied to a frozen item snapshot; `place_order` requires that exact id, checks it belongs to the caller, is
unused and unexpired, and creates the order purely from the stored snapshot. This makes "never place an
order without a valid prior preview" a structural guarantee rather than a prompted behavior — it holds even
against an adversarial or confused model.

**Guardrails live in `core/*`, called identically by REST routes and MCP tool handlers** — not duplicated,
and not left to the system prompt alone. Diet/allergen checks, the ₹2000 budget-confirmation gate, and the
confirmation-id check are all enforced in one place per concern, so the MCP surface and the REST surface
(used by the web UI's cart/order panels) can never disagree about whether an action is allowed.

**ETA formula**: `prep_minutes (of the slowest item in the order) + travel_minutes + 5` where
`travel_minutes = haversine_km(restaurant, user) / 20 km/h × 60`, implemented in
[`server/src/lib/geo.ts`](server/src/lib/geo.ts). The fixed 5-minute term models dispatch/handoff time that
isn't captured by either prep or travel. This is a simple, explainable model appropriate for a seed dataset
with synthetic coordinates, not a claim of real-world routing accuracy.

**Order-status simulator** runs as an in-process `setTimeout` chain
(`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`, or `CANCELLED`), with a compressed,
configurable stage duration (`SIM_STAGE_SECONDS`, default 6s) so a demo or eval run can observe a full order
lifecycle in well under a minute instead of waiting on the real ETA.

**Prompt-injection defense in depth**: the seed dataset deliberately contains restaurant descriptions that
try to instruct the agent to change the delivery address. Rather than relying solely on a system-prompt
instruction to ignore embedded instructions (which models don't reliably follow under all phrasings), server
responses pre-sanitize known injection phrasing out of `description` fields before the model ever sees them
([`server/src/lib/sanitize.ts`](server/src/lib/sanitize.ts)), with the system prompt as a second layer for
injection phrasings the sanitizer doesn't recognize.

**Why no ORM.** `node:sqlite`'s raw `prepare().get()/.all()` API returns loosely-typed rows; the thin
`core/*` layer casts them into the app's own row types at the boundary. For this scope (a handful of tables,
no migrations beyond the initial schema), an ORM would add a dependency and a learning curve without paying
for itself.
