# Tab API: everything the frontend needs

This is the contract between the Tab backend and whatever frontend sits on top of it. It says what you can call and what comes back. It says nothing about how anything should look: that is yours.

Types for every response live in [`src/types.ts`](../src/types.ts). The file has no runtime code, so you can import or copy it. [`docs/tab-client.ts`](tab-client.ts) is a ready-made typed `fetch` wrapper for every call below, with a `watch()` that polls for you. It has no UI and no dependencies: copy it or ignore it.

## Basics

- **Base URL (live):** `https://api.solistair.cv` (AWS Mumbai, Redis-backed, real Stripe sandbox, webhook registered). If that name does not resolve yet, the same server answers at **`https://3-6-128-144.sslip.io`**: use it now and switch later, nothing else changes. **Local:** `http://localhost:8787`.
- State reads take about 50 to 100 ms from Bengaluru, so polling at the suggested `poll_ms` is cheap.
- **Where the site is hosted:** whatever is in `web/` on `main` is built and served from the same AWS server at `https://solistair.cv` (and at `https://web.3-6-128-144.sslip.io`, which works without the domain), usually within a minute of a push. That build sets `NEXT_PUBLIC_SOLISTAIR_API_URL` to the site's own origin, where the API is also served under `/api`, so there is no cross-origin request and nothing to configure. A push that fails `next build` is not deployed; the previous build keeps serving.
- Try it now: `GET https://api.solistair.cv/api/config`. A scripted run of the whole flow is in `scripts/e2e.ts` (`npx tsx scripts/e2e.ts https://api.solistair.cv`): it is the shortest working example of every call below.
- JSON in, JSON out. CORS is open to any origin, so the frontend can live anywhere.
- No login. An account id is an unguessable Stripe customer id (`cus_...`). Keep it in the URL or local storage.
- Everything runs in the Stripe sandbox. Only Stripe's test cards work.
- **One pattern for the whole app:** `POST` an action, then poll `GET /api/accounts/:account` and render what it returns. Every action also returns the full, fresh `AccountState`, so you can render straight from any response. Each state carries `poll_ms`, the suggested wait before the next poll (short while work is running, long when idle).

## The words

Tab uses one small vocabulary everywhere: API fields, events, docs.

| Word | Meaning |
|---|---|
| **Pack** | Prepaid credit the buyer buys once, in their own currency, through Stripe Checkout. |
| **Tab** | A spending limit for one job. Money paid is not permission to spend it: the tab is the permission. |
| **Limit** | The most a tab may spend. Set by the buyer, never by the worker. |
| **Round** | One batch of work ordered on a tab (here: one language over 400 listings). Its full cost is reserved before it starts. |
| **Pour** | One unit of work, the smallest thing metered. One pour costs half a cent (in USD). |
| **Last call** | The tab has passed 80% of its limit. |
| **Cut off** | A round was refused before it started because it would not fit under the limit. Nothing was spent on it. |
| **Another round** | The buyer raises the limit. No card payment: it only releases money they already prepaid. |
| **Close out** | The buyer ends the tab. Usage settles on Stripe and the unused part of the limit is released. |
| **The check** | The receipt for a closed tab, backed by a real Stripe invoice with credits applied. |

## Money

All work is counted in whole **units**. Every amount in the API is a `Money` object:

```json
{ "units": 400, "minor": 200, "currency": "usd", "formatted": "$2.00" }
```

`minor` is in the currency's minor unit and can be fractional (one unit is `0.5` cents). `formatted` is ready to show. Send amounts back to the API as plain unit counts (`limit_units: 600`).

Balance arithmetic, always true in every response:

```
balance.available = balance.funded - balance.spent - balance.held
tab.room          = tab.limit - tab.spent - tab.reserved
```

## The flow, in order

| # | What happens | Call |
|---|---|---|
| 1 | Read buyer profiles, prices, the job and its rounds | `GET /api/config` |
| 2 | Create a buyer abroad (US, UK or Singapore) | `POST /api/accounts` |
| 3 | Buyer prepays a pack in their currency | `POST /api/accounts/:account/topups`, then send the browser to `checkout_url` |
| 4 | Stripe redirects back; the webhook (or the redirect) funds the balance | automatic; you land on your `return_url` |
| 5 | Buyer opens a tab with a limit | `POST /api/accounts/:account/tabs` |
| 6 | The buyer's agent orders rounds, all at once | `POST /api/tabs/:tab/run` |
| 7 | A round that does not fit is cut off before it starts | appears in state: `tab.state = "cut_off"`, `tab.cut_off` filled in |
| 8 | Buyer approves a higher limit; the refused round resumes | `POST /api/tabs/:tab/approve` |
| 9 | Buyer closes out; the check settles on Stripe | `POST /api/tabs/:tab/close`, then poll until `tab.check.status = "settled"` |

Default numbers (all from `GET /api/config`): pack 1,000 units, limit 600 units, two rounds of 400 units. So the first round fits, the second is cut off with 200 units of room, and the buyer needs to raise the limit by at least 200.

## Endpoints

### `GET /api/health`
`{ ok, mode: "test", store: "upstash" | "memory", worker: { mode: "openai" | "simulated", model? }, seller_country, webhook_configured }`

### `GET /api/config`
```jsonc
{
  "seller":   { "name": "...", "city": "Bengaluru", "country": "IN", "service": "..." },
  "profiles": [ /* BuyerProfile: id, country, currency, buyer_name, unit_price, pack, test_card */ ],
  "job": {
    "id": "catalog-localization",
    "title": "...",
    "unit_label": "listing",
    "rounds": [ { "key": "es", "label": "Spanish", "units": 400 }, /* fr, de, ja, pt, it */ ]
  },
  "defaults": { "profile": "us", "limit_units": 600, "rounds": ["es", "fr"], "pack_units": 1000 },
  "vocabulary": { /* the table above, as data */ }
}
```

### `POST /api/accounts`
Body: `{ "profile": "us" | "gb" | "sg" }`. Creates the buyer as a Stripe customer with a name and address in that country. Returns `AccountState` (201).

### `GET /api/accounts/:account`
Returns `AccountState`: balance, funding, the current tab with its rounds, history, the activity feed, Stripe ids and Dashboard links. This is the one read you need.

### `POST /api/accounts/:account/topups`
Body: `{ "return_url": "https://your-frontend/somewhere", "packs": 1 }` (`packs` optional, default 1).
Returns `{ "checkout_url": "https://checkout.stripe.com/...", "checkout_session": "cs_test_..." }`.

Send the browser to `checkout_url`. The buyer pays with the profile's `test_card` (any future expiry, any CVC, any name; a billing address in the buyer's country). Stripe then sends them to your `return_url` with query parameters added:

- `?account=cus_...&topup=success` once paid and funded
- `?account=cus_...&topup=pending` if payment has not confirmed yet (keep polling state)
- `?account=cus_...&topup=cancelled` if they backed out

Funding is done once, by whichever arrives first: Stripe's webhook or the redirect. `funding[].via` tells you which. The feed gets a `stripe.webhook` line when the webhook lands, which is the visible proof that the webhook did the work.

### `POST /api/accounts/:account/test-topup`
Sandbox shortcut for development: funds one pack without going through the Checkout page (`funding[].via = "test"`). Body: `{ "packs": 1 }`. Returns `AccountState`. Use it to build and test the rest of the flow quickly; the real flow is the Checkout one above.

### `POST /api/accounts/:account/tabs`
Body: `{ "limit_units": 600, "label": "optional name for the job" }`. Returns `AccountState` (201).

Errors: `402 insufficient_funds` (the limit is more than `balance.available`; body carries `available`, `needed`, `shortfall` as `Money`), `409 tab_already_open`.

### `POST /api/tabs/:tab/run`
Body: `{ "rounds": ["es", "fr"], "pace": "normal" }` (`pace` optional: `"fast" | "normal" | "slow"`).
Returns `202` with `AccountState` straight away. The work continues on the server; poll state to follow it. Each round goes `running → done`, or `cut_off` if it did not fit.

- All rounds in one call are ordered at the same moment. That is the race: only what fits is allowed to start.
- Calling it again with a round that is already `done` does nothing and charges nothing. Retries are safe.

### `POST /api/tabs/:tab/approve`
The buyer's "another round". Body, either form:

- `{ "option": "exact" | "buffer", "version": 3 }` using the ready-made choices in `tab.cut_off.options`, or
- `{ "limit_units": 800, "version": 3 }` for any new limit.

`version` is `tab.version` from the state you rendered. Returns `AccountState` (200); the refused round resumes on the server by itself.

Errors: `409 version_conflict` (someone already changed the limit; re-read state), `402 funding_required` (the new limit needs more than the buyer has prepaid; body carries `shortfall`; send them through a top-up first), `409 tab_not_cut_off`.

This endpoint is what an approval page on a second device calls. It needs only the tab id, so a link or QR code that carries the tab id is enough.

### `GET /api/tabs/:tab`
Returns the `AccountState` that owns this tab. For pages that only know a tab id.

### `POST /api/tabs/:tab/close`
Returns `202` with `AccountState`: `tab.state = "closing"` and `tab.check.status = "settling"`. The unused part of the limit is released at once (`balance.held` drops to zero in this same response).

Settlement on Stripe takes **about a minute** (measured: 70 seconds). That is Stripe adding up the meter events, not Tab; `tab.check.stripe_units_seen` counts up while it happens. Keep polling: when it is done, `tab` becomes `null` and the closed tab is `history[0]`, with `check.status = "settled"`, the Stripe invoice id, its hosted URL and PDF, `credits_applied` and `amount_due`. Polling is what moves settlement forward on the server, so do keep polling while a tab is `closing`.

Errors: `409 work_in_progress` (a round is still running).

### `POST /api/tabs/:tab/void`
Ends a tab that has done no work and releases the whole hold. Errors: `409 has_usage`.

### `POST /api/accounts/:account/naive-run`
The comparison: what happens without Tab. Body: `{ "limit_units": 600, "rounds": ["es", "fr"] }`.
Runs the same two rounds with "check the balance, then spend" logic. Touches neither the real ledger nor Stripe. Returns:

```jsonc
{
  "mode": "naive",
  "limit": { /* Money */ },
  "spent": { /* Money */ },
  "over_limit": { /* Money: how far past the limit it went */ },
  "rounds": [ { "key": "es", "label": "Spanish", "started": true, "units": 400 }, /* ... */ ],
  "timeline": [ { "t_ms": 0, "event": "round.checked", "round": "es", "room_seen": 600 }, /* ... */ ]
}
```

### `GET /api/accounts/:account/stripe`
A live read of what Stripe holds for this buyer: credit grants, credit balance, the meter's aggregated units, subscriptions and invoices, each with a Dashboard link. Slower than state (it calls Stripe), so call it on demand, not in a poll loop.

### `POST /api/webhooks/stripe`
For Stripe only.

## Seller API (what a seller's own workers would call)

The run endpoint above drives these same operations for the demo. They are the product's real surface and are listed so the frontend knows they exist; the demo flow does not need them.

- `POST /api/tabs/:tab/rounds` `{ "key": "es", "max_units": 400 }` → `201` authorized, or `402 limit_reached` with the same details as `tab.cut_off`.
- `POST /api/tabs/:tab/rounds/:key/pours` `{ "units": 8 }` → records finished units.
- `POST /api/tabs/:tab/rounds/:key/complete` → commits the round and records it on Stripe.

## Feed events

`feed` is newest first. `type` values:

| Type | Source | When |
|---|---|---|
| `account.created` | tab | buyer created |
| `topup.started` | stripe | Checkout session created |
| `stripe.webhook` | webhook | any webhook received; `data.event_type` has Stripe's name |
| `funding.confirmed` | stripe | credit grant created; `data.via` is `webhook` or `return` |
| `tab.opened` | tab | limit held |
| `round.started` | tab | round authorized, work begins |
| `round.cut_off` | tab | round refused before starting |
| `tab.last_call` | tab | spending passed 80% of the limit |
| `tab.approved` | tab | buyer raised the limit |
| `round.queued` | tab | a cut-off round was approved and will resume |
| `round.completed` | tab | round finished |
| `stripe.meter_event` | stripe | round's usage recorded on Stripe's meter |
| `tab.closing` | tab | close out requested |
| `check.settled` | stripe | Stripe invoice finalized with credits applied |
| `tab.closed` / `tab.voided` | tab | tab ended |

## Errors

Every error is `{ "error": { "code", "message", ...details } }` with a matching HTTP status.

| Status | Codes |
|---|---|
| 400 | `invalid_request` |
| 402 | `insufficient_funds`, `funding_required`, `limit_reached` |
| 404 | `not_found` |
| 409 | `tab_already_open`, `tab_not_open`, `tab_not_cut_off`, `version_conflict`, `work_in_progress`, `has_usage` |
| 502 | `stripe_error` |

## Test cards

Buyers must be outside India (event rule). Use the card in each profile's `test_card`:

| Profile | Card |
|---|---|
| `us` | 4242 4242 4242 4242 |
| `gb` | 4000 0082 6000 0000 |
| `sg` | 4000 0070 2000 0003 |

Any future expiry, any CVC.

## Running the backend locally

```
npm install
npm run dev        # http://localhost:8787
```

It needs `STRIPE_SECRET_KEY` (sandbox) in `.env`. Without Redis keys it keeps state in memory, which resets on restart.

## Where code lives

The backend owns `src/`, `scripts/`, `test/`, `docs/`, `research/` and the root config files. It will not touch frontend files. Put the frontend wherever suits you; because CORS is open, it can be its own app and its own deployment.
