# Sandbox smoke test: what Stripe actually does for Tab

Measured on 13 Dec 2026 in the real Stripe sandbox (test mode) of the India account. Source: `scripts/smoke.mjs` (4 full runs, about 3 minutes each) plus three small probes. Every statement is an observed API response unless marked NOT DETERMINED (collected in section 17). Where a value varied, the samples are listed.

- Account: `GET /v1/account` returns `country=IN`, `default_currency=inr`, `charges_enabled=false`. Test payments still succeed.
- SDK: stripe-node 23.3.0, which pins `2026-11-18.endive`. The account default (a request sent with no `Stripe-Version` header) is also `2026-11-18.endive`.
- Network: all calls from a laptop in India. Most calls take 0.2 to 0.5 s, writes on subscriptions and invoices 1 to 1.7 s.
- Error text: stripe-node 23 prefixes `err.message` with `[req_...] `. Messages below are shown without the prefix. Match with `includes`, not equality.
- SDK naming: the balance call is `stripe.billing.creditBalanceSummaries.retrieve` (plural) in v23. `creditBalanceSummary` does not exist.

Re-run:

```
node scripts/smoke.mjs                 # everything below, fresh objects named "Tab smoke ... <ts>"
node scripts/smoke.mjs --skip-extras   # items 1 to 13 only (no multi-currency close, reopen, same-minute checks)
node scripts/probe-latency.mjs         # event -> billable latency distribution (30 events, 5 s apart)
node scripts/probe-rounding.mjs        # rounding of quantity x unit_amount_decimal
node scripts/probe-void.mjs in_...     # void an open smoke invoice, check credits come back
```

The smoke script cancels its own leftover subscriptions at the end (`--keep` prevents that). Each full run deliberately produces two open overage invoices on its own smoke customers (Singapore S$2.20, second US tab $1.00). Their ids are in the final `SUMMARY` line as `sgd.invoiceId` and `reopen.invoiceId`; void them with `probe-void.mjs`. The six from the runs below are already voided. The file in place is byte-for-byte the version that produced run 4 (exit 0).

## 0. Findings that change the design

1. **A meter event takes 30 to 70 seconds to become billable.** 69 samples, minimum 30.7 s, maximum 68.9 s, median about 47 s for a steady stream and about 60 s for a burst. Same on a meter created 12 seconds earlier and on one 8 minutes old. Meter event summaries and `invoices.createPreview` flip together (within 2 s of each other). Details in section 6.
2. **Closing too early loses the usage silently.** Cancel with `invoice_now` and finalize straight after sending events: the invoice is `paid` for 0 units and the credits are untouched (4 of 4 runs). Nothing errors. Section 9.
3. **The draft is computed at cancel time, is stale when re-read, and is recomputed at finalization.** So there are two safe closes: wait for the preview, then cancel and finalize (verifiable before the irreversible step, 14 of 14), or cancel at once and finalize only after the usage is visible (4 of 4). Close is therefore a two-phase, asynchronous operation of roughly 35 to 75 s. Section 8 and 9.
4. **Usage windows are rounded out to whole UTC minutes, so two tabs of one customer that share a minute are both billed for all usage in that minute.** Measured twice: true usage 100 + 7 units, billed 107 + 107, credits debited 108c instead of 54c. Opening the second tab after the next minute boundary fixes it (measured once: billed 100 and 7). Section 14.
5. **Server-side test payments need `off_session: true`.** Without it every card returns `requires_action` (3DS). With it the payment succeeds, provided there is a description and a customer with name and address. `payment_method_types` is rejected outright on this API version. Section 11.
6. **Defaults are fine for opening a tab.** A metered-only subscription with no payment method is `active` immediately, with no first invoice. Multi-currency through `currency_options` works for the metered price, the pack price, subscriptions, credit grants and Checkout. Sections 2 to 5 and 10.
7. Smaller facts worth building on: the preview shows credits applied (section 7); the credit balance does not move until finalization (section 8); voiding an invoice gives the credits back at once (section 14); amounts round half up per invoice line (section 14); a duplicate meter event `identifier` is a 400 error, not a silent no-op (section 6).

## 1. Billing meter: PASS

```js
const meter = await stripe.billing.meters.create({
  display_name: `Tab smoke units ${ts}`,
  event_name: `tab_smoke_units_${ts}`,
  default_aggregation: { formula: 'sum' },
  customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
  value_settings: { event_payload_key: 'value' },
});
```

Result: `status: "active"`, `event_time_window: null`, id `mtr_test_...`. 511, 220, 356, 243 ms. No India restriction. No `metadata` was sent (not tested whether meters accept it).

## 2. Product and metered price with currency_options: PASS

```js
const product = await stripe.products.create({ name: `Tab smoke usage ${ts}`, metadata });
const usagePrice = await stripe.prices.create({
  product: product.id,
  currency: 'usd',
  unit_amount_decimal: '0.5',          // half a US cent
  billing_scheme: 'per_unit',
  recurring: { interval: 'month', usage_type: 'metered', meter: meter.id },
  currency_options: { gbp: { unit_amount_decimal: '0.4' }, sgd: { unit_amount_decimal: '0.65' } },
  metadata,
});
```

Yes, the API accepts `currency_options` with decimal amounts on a metered price (4 of 4 runs, 320 to 499 ms). Response has `unit_amount: null`, `unit_amount_decimal: "0.5"`. `currency_options` is only returned with `expand: ['currency_options']`, and then reads `{gbp: {unit_amount_decimal: "0.4"}, sgd: {unit_amount_decimal: "0.65"}, usd: {unit_amount_decimal: "0.5"}}`. One price per currency was therefore never needed and was not exercised (the script has the fallback path; it did not trigger).

## 3. One-time credit pack price: PASS

```js
const packPrice = await stripe.prices.create({
  product: packProduct.id, currency: 'usd', unit_amount: 500,
  currency_options: { gbp: { unit_amount: 400 }, sgd: { unit_amount: 650 } },
  metadata,
});
```

`type: "one_time"`, options stored as gbp 400, sgd 650, usd 500. 308 to 439 ms.

## 4. Customers and subscriptions: PASS, active immediately with defaults

```js
const customer = await stripe.customers.create({
  name: 'Tab smoke Jenny Rosen',
  email: `tab-smoke-us-${ts}@example.com`,
  address: { line1: '510 Townsend St', city: 'San Francisco', state: 'CA', postal_code: '94103', country: 'US' },
  metadata,
});
const sub = await stripe.subscriptions.create({
  customer: customer.id,
  items: [{ price: usagePrice.id }],   // metered price only, no payment method anywhere
  metadata,
});
// UK and Singapore: same call plus currency: 'gbp' / currency: 'sgd' (picked from the price's currency_options)
```

| Variant | status | collection_method | latest_invoice | ms (4 runs) |
|---|---|---|---|---|
| defaults | `active` | `charge_automatically` | `null` | 1329, 922, 1554, 1054 |
| `collection_method: 'send_invoice', days_until_due: 30` | `active` | `send_invoice` | `null` | 1045, 742, 947, 1178 |
| `payment_behavior: 'default_incomplete'` | `active` | `charge_automatically` | `null` | 804, 924, 732, 959 |
| UK customer, `currency: 'gbp'` | `active`, `currency: "gbp"` | `charge_automatically` | `null` | 941, 790, 1962, 1122 |
| Singapore customer, `currency: 'sgd'` | `active`, `currency: "sgd"` | `charge_automatically` | `null` | 731, 993, 825, 983 |

- No extra parameter is needed to be active at once. `send_invoice` adds nothing.
- Every subscription comes back with `billing_mode: {type: "flexible", flexible: {proration_discounts: "included"}}` without asking for it, and **no invoice is created at subscription start** (`latest_invoice: null`).
- Every subscription also gets a `pending_setup_intent` (`seti_...`), because there is no payment method. Harmless, but it is one extra object per tab.
- `currency: 'usd'` passed explicitly to `subscriptions.create` was not tested (omitted for USD).

## 5. Credit grant and balance summary: PASS

```js
const grant = await stripe.billing.creditGrants.create({
  customer: customer.id,
  name: 'Tab smoke pack',
  amount: { type: 'monetary', monetary: { currency: 'usd', value: 500 } },
  category: 'paid',
  applicability_config: { scope: { price_type: 'metered' } },
  metadata,
});
const summary = await stripe.billing.creditBalanceSummaries.retrieve({
  customer: customer.id,
  filter: { type: 'applicability_scope', applicability_scope: { price_type: 'metered' } },
});
const availableCents = summary.balances[0].available_balance.monetary.value;   // 500
```

- Grant: 321, 259, 312, 426 ms. Comes back with `effective_at` = now, `expires_at: null`, `priority: 50`.
- The `filter` is mandatory. Without it: HTTP 400, `code: "parameter_missing"`, `param: "filter"`, message `Missing required param: filter.`
- Both filters work and return the same shape: `{type: 'applicability_scope', applicability_scope: {price_type: 'metered'}}` and `{type: 'credit_grant', credit_grant: grant.id}`.
- Response: `balances: [{available_balance: {type: "monetary", monetary: {currency: "usd", value: 500}}, ledger_balance: {... 500}}]`. The balance is correct on the first read, 0.3 to 0.8 s after creating the grant. Read takes 194 to 538 ms.
- GBP and SGD grants (`currency: 'gbp', value: 400`, `currency: 'sgd', value: 300`) work the same and apply to GBP and SGD subscriptions (section 14).

## 6. Meter events and how long until they are billable: PASS, 30 to 70 s

```js
await stripe.billing.meterEvents.create({
  event_name: meter.event_name,
  payload: { stripe_customer_id: customer.id, value: '400' },
  identifier: `tab_smoke_${ts}_${customer.id}_e1`,     // unique per event
});
```

Each call: 227 to 750 ms (one 848 ms). The response echoes `identifier`, `timestamp` and `created`.

Reading the aggregate:

```js
const start = Math.floor(runStart / 60) * 60 - 60;               // must be minute-aligned
const end = Math.floor(Date.now() / 1000 / 60) * 60 + 120;       // minute-aligned, a future end is accepted
const s = await stripe.billing.meters.listEventSummaries(meter.id, { customer: customer.id, start_time: start, end_time: end });
const total = s.data.reduce((a, d) => a + d.aggregated_value, 0);
const pv = await stripe.invoices.createPreview({ customer: customer.id, subscription: sub.id });
```

Seconds from the second event being accepted until (a) summaries show 800 and (b) the preview shows a line with quantity 800 and amount 400, polling every 2 s:

| Run | Meter age when sent | (a) summaries = 800 | (b) preview qty 800 / amount 400 |
|---|---|---|---|
| 1 | 14 s | 36.9 s | 36.9 s |
| 2 | 11 s | 60.9 s | 60.9 s |
| 3 | 13 s | 67.2 s | 67.2 s |
| 4 | 12 s | 61.2 s | 61.2 s |

Other samples from the same runs, meter 1.5 to 2.5 minutes old (UK, Singapore, second tab, close variants): 68.4, 68.9, 60.8, 60.8, 58.4, 58.6, 54.5, 58.2, 56.0, 52.8, 41.9, 38.3, 61.3, 65.0, 63.2, 60.7, 58.7, 62.1 s.

Latency probe, meter 5 to 8 minutes old, 30 events of value 1 sent 5 s apart, polled every second: min 30.7 s, median 47.4 s, p90 61.9 s, max 65.6 s. Events become visible in batches: the total jumped 0, 1, 9, 11, 15, 22, 27, 29, 30 with 24 to 34 s between most jumps. Nothing was ever visible in under 30 s.

Rounding probe, same meter 15 to 20 minutes old, preview polled every 3 s: 60.5 to 64.8 s for 8 customers in the first run, 42.6 to 47.8 s for 9 customers in the second.

- (a) and (b) flipped in the same poll in all but two cases, where the preview led by 1 to 2 s.
- A fresh meter is not slower than a warm one.
- Before the flip both read 0. There was no partial value for a burst (never 400 of 800); a stream becomes visible in order.
- Duplicate `identifier`: HTTP 400, no `code`, message `An event already exists with identifier <identifier>.` The duplicate is not counted (totals stayed at 800). A retry wrapper must treat this message as success.
- Poll cost: one `listEventSummaries` plus one `createPreview` in parallel fit inside the 2 s interval (31 polls in 60.9 s). Single `createPreview` calls measured 536, 568, 628 ms.

## 7. What the preview contains: PASS, credits are shown as applied

`stripe.invoices.createPreview({ customer, subscription })` once the usage is visible:

- `total: 0`, `subtotal: 400`, `amount_due: 0`, `amount_paid: 0`, `amount_remaining: 0`, `status: "draft"`, `billing_reason: "upcoming"`.
- Credit fields: `total_pretax_credit_amounts: [{amount: 400, type: "credit_balance_transaction", credit_balance_transaction: null}]`. Also present and 0: `pre_payment_credit_notes_amount`, `post_payment_credit_notes_amount`.
- One line: `description: "800 × Tab smoke usage <ts> (at $0.005 / month)"`, `quantity: 800`, `amount: 400`, `pricing.unit_amount_decimal: "0.5"`, `pricing.price_details.price: <usage price id>`, `pretax_credit_amounts: [{amount: 400, type: "credit_balance_transaction", credit_balance_transaction: null}]`, `period: {start: <subscription start rounded down to the minute>, end: start + 1 month}`.

So yes: the preview shows the credit grant being applied, as an amount with a null transaction id. When credits do not cover the usage the preview shows the remainder (Singapore: `subtotal 520`, credit 300, `total 220`, `amount_due 220`). Before the usage is visible the preview has the same single line with `quantity: 0`, `amount: 0`.

## 8. Close after the usage is visible: PASS

```js
const canceled = await stripe.subscriptions.cancel(sub.id, { invoice_now: true });
const draft = await stripe.invoices.retrieve(canceled.latest_invoice);     // or invoices.list({ customer })
const invoice = await stripe.invoices.finalizeInvoice(draft.id);
const summary = await stripe.billing.creditBalanceSummaries.retrieve({ customer, filter });
```

| Step | Result | ms (runs 1 to 4) |
|---|---|---|
| `subscriptions.cancel(id, {invoice_now: true})` | `status: "canceled"`, `latest_invoice: "in_..."` (a string id) | 1176, 1006, 9017, 1257 |
| `invoices.list({customer})` | exactly one invoice, the closing one | 264, 443, 281, 383 |
| `invoices.retrieve` | `status: "draft"`, `billing_reason: "subscription_cycle"`, `auto_advance: true`, `automatically_finalizes_at` = created + 3601 s, `subtotal 400`, `total 0`, line quantity 800, credit 400 with null transaction id, no `hosted_invoice_url` | 328, 314, 558, 435 |
| credit balance while still draft | available 500, ledger 500 (unchanged) | 229 (run 4 only) |
| `invoices.finalizeInvoice` | `status: "paid"`, `total 0`, `amount_due 0`, `amount_paid 0`, `amount_remaining 0`, `subtotal 400`, `total_pretax_credit_amounts: [{amount: 400, credit_balance_transaction: "cbtxn_test_..."}]`, `hosted_invoice_url` present, `invoice_pdf` present, `auto_advance: false` | 1261, 1438, 1682, 1511 |
| balance summary | available 100, ledger 100, correct on the first read 0.2 to 0.3 s after finalize | 222, 271, 264, 229 |

- The invoice is a draft. It does not finalize itself for an hour (`automatically_finalizes_at` is one hour after creation; not waited for). Finalize explicitly.
- A fully credit-covered invoice goes straight to `paid` in the finalize response. `amount_paid` stays 0: the credits reduce `total`, they are not a payment.
- Yes, the balance is 100 cents afterwards. `creditBalanceTransactions.list({customer})` shows `{type: "debit", debit: {amount: {monetary: {value: 400}}, credits_applied: {invoice: "in_..."}}}` and the original `{type: "credit", ... 500}`.
- **The credit balance does not move while the invoice is a draft** (500/500 with a draft showing 400 of credits; same in the 8 other draft reads of run 4). It moves at finalization.
- Whole close, cancel plus finalize: 2.4, 2.4, 10.7, 2.8 s. The 9 s cancel in run 3 was a one-off slow response (a retrieve and a finalize in the same 10 seconds took 6.9 and 7.7 s). Allow 15 s per call.
- The draft right after cancel already matched the preview in all 14 closes that waited for the preview first (4 US, 4 UK, 4 Singapore, 2 second-tab).

## 9. Close immediately after sending events (no waiting): the usage is MISSED if you finalize, INCLUDED if you hold the draft

Same US setup on a fresh customer (subscription, 500c grant), two events of 400, then `subscriptions.cancel(id, {invoice_now: true})` in the same second.

Right after cancel (all runs): draft invoice with one line `"0 × Tab smoke usage ..."`, `quantity: 0`, `subtotal 0`, `total 0`, no credits.

| Variant | What was done | Final invoice | Credit balance | Runs |
|---|---|---|---|---|
| 9a | finalize straight away (about 1.5 s after the last event) | `paid`, quantity 0, total 0. **Usage missed.** The meter showed 800 about 54 to 68 s later, after the subscription was gone. | 500 (untouched) | 4 of 4 |
| 9b | leave the draft, poll summaries, finalize the moment they show 800 (58.4, 52.8, 60.7 s after the last event; run 1 used a fixed 75 s hold) | `paid`, quantity 800, subtotal 400, credits 400. **Usage included.** | 100 | 4 of 4 |

- Re-reading the draft never showed the usage. `invoices.retrieve` on the draft still said quantity 0 at the very moment the summaries said 800; the finalize response one second later said 800. Finalization recomputes the metered line; reads do not.
- So: you must wait for aggregation before **finalizing**. You do not strictly have to wait before cancelling.
- Recommended anyway: wait for the preview, then cancel, then finalize (section 8). Only that order lets you compare the quantity with your own ledger before the irreversible step. With 9b you find out what was billed after the invoice is final.
- Timings: cancel 877 to 1198 ms, finalize 1116 to 1634 ms (one 7693 ms).

## 10. Checkout Session for the credit pack: PASS for usd, gbp, sgd

```js
const session = await stripe.checkout.sessions.create({
  mode: 'payment',
  line_items: [{ price: packPrice.id, quantity: 1 }],
  currency: 'usd',                                  // 'gbp' and 'sgd' for those customers
  customer: customer.id,
  invoice_creation: { enabled: true },
  billing_address_collection: 'required',
  payment_intent_data: { description: 'Tab credit pack' },
  success_url: 'https://example.com/success?session_id={CHECKOUT_SESSION_ID}',
  cancel_url: 'https://example.com/cancel',
  metadata,
});
```

| currency | created | amount_total | url | ms (4 runs) |
|---|---|---|---|---|
| usd | yes, `status: "open"`, `payment_status: "unpaid"` | 500 | present, host `checkout.stripe.com` | 1666, 901, 814, 484 |
| gbp | yes | 400 | present | 664, 778, 478, 809 |
| sgd | yes | 650 | present | 660, 475, 562, 745 |

No export-rule or other error at creation. `payment_method_types` comes back as `["card"]` (dashboard-managed; cards are the only method enabled). `invoice_creation.enabled: true`. Paying on the hosted page was not done (section 17).

## 11. Server-side test payment: PASS only with `off_session: true`

Working call (usd in 4 of 4 runs, gbp and sgd in 3 of 3, 983 to 1301 ms):

```js
const pi = await stripe.paymentIntents.create({
  amount: 500, currency: 'usd',
  customer: customer.id,                 // must have name and address
  payment_method: 'pm_card_visa',        // also pm_card_us; pm_card_gb for gbp; pm_card_sg for sgd
  confirm: true,
  off_session: true,                     // the fix
  description: 'Tab smoke credit pack',  // mandatory
  automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
  metadata,
});
// status "succeeded", amount_received 500, latest_charge "ch_..."
```

| Variant | Result |
|---|---|
| As specified (no `off_session`), `pm_card_visa` | `status: "requires_action"`, `next_action.type: "use_stripe_sdk"`, no charge |
| `pm_card_us`, no `off_session` | `requires_action` |
| `pm_card_visa` plus `shipping {name, address}` | `requires_action` (shipping does not help) |
| `pm_card_gb` in gbp, `pm_card_sg` in sgd, no `off_session` | `requires_action` |
| no description, or no customer, without `off_session` | `requires_action` (the export rule is not checked until the charge is attempted) |
| **`off_session: true`** with `pm_card_visa`, `pm_card_us`, `pm_card_gb` (gbp), `pm_card_sg` (sgd) | **`succeeded`** |
| `off_session: true` without `description` | 400, `param: "description"`: `As per Indian regulations, export transactions require a description. More info here: https://stripe.com/docs/india-exports`. PaymentIntent left in `requires_payment_method`. |
| `off_session: true` without `customer`, or with a customer that has no name and address | 400, `code: "cross_border_classification_missing_name_and_address"`: `As per Indian regulations, export transactions require a customer name and address. More info here: https://stripe.com/docs/india-exports` |
| `payment_method_types: ['card']` instead of `automatic_payment_methods` | 400: ``The `payment_method_types` parameter is no longer supported. Payment methods are now managed from your Dashboard settings (https://dashboard.stripe.com/settings/payment_methods). For migration guidance, see https://docs.stripe.com/payments/payment-methods/dynamic-payment-methods.`` |
| `error_on_requires_action: true` | 400: ``The `error_on_requires_action` parameter can't be used with PaymentIntents which use payment methods managed through the Dashboard at https://dashboard.stripe.com/account/payments/settings. Either omit `error_on_requires_action` when confirming this PaymentIntent (and handle any next actions that may be required) or create a different PaymentIntent that uses `payment_method_types`.`` |

So on this account an on-session card payment always stops for 3DS, and the India export rule (description, customer name, customer address) is enforced in the sandbox at charge time. The customer's own `name` and `address` satisfy it; no shipping needed. Never send `payment_method_types`.

## 12. Billing alert: PASS (created)

```js
const alert = await stripe.billing.alerts.create({
  title: `Tab smoke alert ${ts}`,
  alert_type: 'usage_threshold',
  usage_threshold: {
    gte: 480, meter: meter.id, recurrence: 'one_time',
    filters: [{ type: 'customer', customer: customer.id }],
  },
});
```

Object returned (356, 248, 274, 226 ms):

```json
{"id":"alrt_test_...","object":"billing.alert","alert_type":"usage_threshold","livemode":false,"status":"active",
 "title":"Tab smoke alert 1797144349",
 "usage_threshold":{"filters":[{"customer":"cus_...","type":"customer"}],"gte":480,"meter":"mtr_test_...","recurrence":"one_time"}}
```

Not waited for. One free observation: at the end of run 4, `events.list({type: 'billing.alert.triggered'})` returned 0 events, although the alerts of runs 1 to 3 were 4 to 17 minutes old and each customer was already at 800 or 1200 units (above 480) when its alert was created. So creating an alert on a customer who is already over the threshold does not fire it by itself. No usage was reported after any alert was created, so firing latency is NOT DETERMINED.

## 13. API version, headers, rate limits

- API version in use: `2026-11-18.endive` (response header `stripe-version`; equals `Stripe.API_VERSION` in stripe-node 23.3.0; equals the account default).
- No rate-limit headers on successful responses. Header names seen: `request-id`, `stripe-version`, `idempotency-key`, `original-request`, `stripe-should-retry` (`false`), `x-stripe-priority-routing-enabled` (`true`), `x-stripe-routing-context-priority-tier` (`api-testmode`), `x-wc`, plus CORS, cache and security headers.
- No 429 in roughly 2,500 calls, peaking near 10 calls per second (seven flows polling in parallel plus a probe).

## 14. Extra checks that matter for the architecture

**UK and Singapore tabs, end to end (4 runs each).** Same price, `currency: 'gbp'` / `'sgd'` on the subscription, grant in the same currency, two events of 400.
- UK: preview and invoice line `"800 × ... (at £0.004 / month)"`, amount 320, credits 320, invoice `paid`, balance 400 to 80.
- Singapore, credit smaller than usage (grant 300, usage 520): preview `total 220`, `amount_due 220`. After finalize: `status: "open"`, `subtotal 520`, `total 220`, `amount_due 220`, `amount_paid 0`, credits 300, balance 0, `hosted_invoice_url` present, `auto_advance` stays `true`. Still `open` 2.5 s later (no payment method to charge).

**Second tab for the same customer (runs 3 and 4).** After the first close left 100c, a new subscription plus 400 units (200c): the preview and invoice bill only the 400 new units (summaries for the customer read 1200), the leftover 100c is applied, the invoice is `open` with `amount_due 100`, balance 0. Credits carry across tabs; earlier usage does not, as long as it lies in an earlier minute (next item).

**Same-minute double billing (runs 3 and 4, reproduced both times).** The usage line `period` is not the subscription's lifetime. It is `start` = `start_date` rounded down to the minute and `end` = `ended_at` rounded up to the minute (for a preview: start plus one month). Everything the customer's meter recorded inside that window is billed:
- Event timestamps after `ended_at` but in the same minute are billed (events stamped up to 3 s after `ended_at` were on the invoice, runs 2 and 4; timestamps up to T+4 s in the future were accepted).
- Two subscriptions of one customer in one minute: tab 1 (start :08, one event of 100, cancelled at :09), tab 2 opened at :10 with one event of 7, all inside one UTC minute. Tab 1 invoice: `"107 × ..."`, 54c. Tab 2 preview and invoice: `"107 × ..."`, 54c. Both lines carry the identical one-minute `period`. Balance 500 to 392 for 54c of real usage.
- Mitigation, measured once (run 4): open tab 2 only after the UTC minute containing tab 1's `ended_at` is over. Result: tab 1 billed 100 (50c), tab 2 billed 7 (4c), balance 446. Rule for the backend: `earliestOpen = (Math.floor(prev.ended_at / 60) + 1) * 60`.
- This is on top of the known rule that two simultaneously open tabs of one customer bill the same usage twice.

**Rounding (probe, two runs, 9 cases).** Line amount = total quantity x `unit_amount_decimal`, rounded half up, once per invoice line: 1 x 0.5 = 1, 3 x 0.5 = 2, 5 x 0.5 = 3, 125 x 0.5 = 63, 10 x 0.65 = 7, 1 x 0.65 = 1, 1 x 0.4 = 0, 2 x 0.4 = 1, and 63 x 0.5 = 32, 107 x 0.5 = 54 on real invoices. Half-even, floor and ceil each contradict at least one case. Three separate events of 1 unit gave quantity 3 and amount 2, not 3, so rounding happens on the aggregated quantity, not per event. In the ledger compute the bill as `Math.floor(totalUnits * unitDecimal + 0.5)` on the tab total (do the multiplication in integers, for example hundredths of a cent, to avoid float error).

**Voiding gives credits back (probe, 6 invoices).** `stripe.invoices.voidInvoice(id)` on the open overage invoices: `open` to `void` in 815 to 1635 ms, and the balance went from 0 back to 300 (or 100) on the next read. The ledger gains `{type: "credit", credit: {type: "credits_application_invoice_voided"}}`. The cancelled subscription is not revived, so this undoes the credit application, not the close.

**Draft timing.** `automatically_finalizes_at` on every closing draft was creation time plus 3601 s.

## 15. Timings at a glance

| Call | Typical | Worst seen |
|---|---|---|
| `billing.meters.create` | 220 to 511 ms | 511 ms |
| `prices.create` | 308 to 499 ms | 499 ms |
| `customers.create` | 331 to 864 ms | 949 ms |
| `subscriptions.create` | 0.7 to 1.6 s | 1962 ms (one 4933 ms under parallel load) |
| `billing.creditGrants.create` | 259 to 741 ms | 741 ms |
| `billing.creditBalanceSummaries.retrieve` | 194 to 538 ms | 538 ms |
| `billing.meterEvents.create` | 227 to 750 ms | 848 ms |
| event accepted to visible in summaries and preview | 30 to 70 s | 68.9 s |
| `invoices.createPreview` | 536 to 628 ms | 628 ms |
| `subscriptions.cancel` with `invoice_now` | 0.9 to 1.9 s | 9017 ms |
| `invoices.retrieve` | 250 to 560 ms | 6878 ms |
| `invoices.finalizeInvoice` | 1.1 to 1.7 s | 7693 ms |
| balance correct after finalize | first read, 0.2 to 0.5 s later | 0.5 s |
| `checkout.sessions.create` | 475 to 900 ms | 1666 ms |
| `paymentIntents.create` with confirm | 0.8 to 1.3 s | 1671 ms |
| `billing.alerts.create` | 226 to 356 ms | 356 ms |
| `invoices.voidInvoice` | 815 to 1031 ms | 1635 ms |

Item 6: 36.9, 60.9, 67.2, 61.2 s. Item 8 (cancel plus finalize): 2.4, 2.4, 10.7, 2.8 s. Item 9: finalize at once = usage missed 4 of 4; finalize once visible (52.8 to 60.7 s after the last event) = usage included 4 of 4.

## 16. Recommended final call sequence

Setup, once: the three creates in sections 1 to 3. Keep `meter.event_name`, `usagePrice.id`, `packPrice.id`.

**Fund (Checkout, then credit grant).**

```js
// 1. customer with name + full address (export rule), once per user
// 2. Checkout Session exactly as in section 10, with currency = 'usd' | 'gbp' | 'sgd'
// 3. on the success_url handler (or checkout.session.completed): verify, then grant
const s = await stripe.checkout.sessions.retrieve(sessionId);
if (s.payment_status === 'paid') {
  await stripe.billing.creditGrants.create({
    customer: s.customer,
    name: `Tab pack ${s.id}`,
    amount: { type: 'monetary', monetary: { currency: s.currency, value: s.amount_total } },
    category: 'paid',
    applicability_config: { scope: { price_type: 'metered' } },
    metadata: { checkout_session: s.id },
  }, { idempotencyKey: `grant_${s.id}` });
}
// automated tests: replace steps 2 and 3 by the PaymentIntent in section 11 (off_session: true), then the same grant
```

Measured: session creation in three currencies, the grant, the balance. Not measured: the hosted payment itself, `payment_status === 'paid'` after it, and the idempotency key on the grant.

**Open tab (subscription).**

```js
// guards in your own store: one open tab per customer, and
// now >= (Math.floor(previousTab.ended_at / 60) + 1) * 60     (section 14, same-minute double billing)
const bal = await stripe.billing.creditBalanceSummaries.retrieve({ customer, filter: { type: 'applicability_scope', applicability_scope: { price_type: 'metered' } } });
const sub = await stripe.subscriptions.create({
  customer, items: [{ price: usagePrice.id }],
  ...(currency !== 'usd' ? { currency } : {}),
  metadata: { tab_id },
});   // status 'active', latest_invoice null, about 1 s
```

**Record usage (meter event).**

```js
try {
  await stripe.billing.meterEvents.create({
    event_name, payload: { stripe_customer_id: customer, value: String(units) },
    identifier: `${tabId}-${seq}`,
  });
} catch (e) {
  if (!String(e.message).includes('An event already exists with identifier')) throw e;   // retry of a sent event
}
// keep the running total in your own ledger: Stripe will not show it for 30 to 70 s
```

**Close (invoice with credits applied).** Two phases. Phase 1 answers the user at once from the ledger. Phase 2 is polled (client-driven polling fits serverless; guard it with a lock so cancel runs once).

```js
// phase 1, immediately: tab.status = 'settling'; refuse further usage; ledgerUnits = total sent
// phase 2, every 2 to 3 s, expect 30 to 70 s, alarm at 120 s:
const pv = await stripe.invoices.createPreview({ customer, subscription: sub.id });
const line = pv.lines.data.find((l) => l.pricing?.price_details?.price === usagePrice.id);
if (line && line.quantity === ledgerUnits) {
  const canceled = await stripe.subscriptions.cancel(sub.id, { invoice_now: true });          // about 1 s
  const draft = await stripe.invoices.retrieve(canceled.latest_invoice);                      // status 'draft'
  if (draft.lines.data[0].quantity !== ledgerUnits) throw new Error('draft does not match ledger, do not finalize');
  const invoice = await stripe.invoices.finalizeInvoice(draft.id);                            // about 1.5 s
  // invoice.status: 'paid' when credits cover it (total 0), 'open' with amount_due > 0 otherwise
  // invoice.total_pretax_credit_amounts[].amount = credits applied; invoice.hosted_invoice_url is now set
  const after = await stripe.billing.creditBalanceSummaries.retrieve({ customer, filter });   // already updated
  // store canceled.ended_at: the next tab may not open before the following UTC minute
}
```

- A tab with no usage: `ledgerUnits === 0` matches the preview at once; the close produces a 0-unit invoice that finalizes as `paid`.
- If the preview never matches within 120 s: cancel with `invoice_now`, keep polling `meters.listEventSummaries` for the customer until it equals the ledger, then finalize (variant 9b). Never finalize on a timer alone.
- Overage (usage above credits) ends as an `open` invoice with a hosted payment link. The hold ledger should make that impossible; if it happens, show `hosted_invoice_url` or void the invoice (credits return).
- Set a 15 s timeout budget per Stripe call in the close path (one 9 s cancel was seen).

## 17. Not determined

- Paying a Checkout Session on the hosted page (card entry, the 3DS step, the invoice produced by `invoice_creation`, `payment_status: "paid"`, the `checkout.session.completed` payload). Needs one human click-through with a test card. Expect a 3DS challenge, given section 11.
- Whether the export rule blocks a Checkout Session created without `payment_intent_data.description` or without `billing_address_collection` (only tested with both present).
- Billing alert firing and its latency (not waited for, as instructed; see the one observation in section 12).
- Whether a closing draft really finalizes itself after the hour in `automatically_finalizes_at` (not waited for).
- What Stripe does with an `open` overage invoice over time (retries, emails). It was still `open` after 2.5 s; all six were then voided.
- Live-mode latency. Everything here is sandbox.
- Latency under real load (more than 30 events, more than nine customers at once) and the true upper bound. Nothing exceeded 69 s in 69 samples; the script's 120 s budget was never hit.
- Rate-limit behaviour at the 25 requests per second sandbox limit (never reached).
- Webhooks of any kind (none created, as instructed). Events were only read once through `events.list`.
- Alternatives to cancelling for a mid-cycle invoice (`billing_cycle_anchor: 'now'`), a long-lived subscription per customer, a currency mismatch between grant and subscription, `metadata` on meters, an explicit `currency: 'usd'` on the subscription: not tested.
- Separate prices per currency: not needed, not tested.

## 18. Against research/01-stripe-build-path.md

| 01 said | Measured |
|---|---|
| Meter latency unpublished, UNVERIFIED | 30 to 70 s in the sandbox, summaries and preview together |
| Golden path steps 14 to 16: poll preview, cancel with `invoice_now`, finalize | Works exactly as written, 14 of 14 |
| Gotcha 1: cancel too early and the final invoice is short | True if you finalize early. The draft is recomputed at finalization, so a late finalize recovers it |
| Gotcha 2: cancel-time invoice may sit in draft, auto-finalize UNVERIFIED | Always `draft`, `auto_advance: true`, `automatically_finalizes_at` = +1 hour. Finalize explicitly |
| Gotcha 3: two open tabs for one customer bill the same usage | Confirmed in effect, and stronger: two consecutive tabs that share a UTC minute also double bill |
| Balance "can show zero while credits sit on a draft invoice" | Not seen. Balance was unchanged (500/500) during every draft and dropped only at finalization |
| Voiding an invoice reinstates credits | Confirmed, 6 of 6, immediately |
| `billing_mode=flexible`: first invoice omits metered lines | Flexible is the default here and there is no first invoice at all (`latest_invoice: null`) |
| India: name, address, description enforcement in sandbox "assume enforced" | Enforced, at charge time, with the two error messages in section 11 |
| India: expect 3DS | Confirmed for every on-session card PaymentIntent; `off_session: true` avoids it for tests |
| Meters, credit grants, alerts on an India account UNVERIFIED | All work |
| Alerts evaluate usage reported before the alert existed | Creating the alert on an already-over-threshold customer did not fire it; behaviour on the next usage event not tested |

## Objects left in the sandbox

All named `Tab smoke ...` with metadata `{app: "tab", kind: "smoke", run: "<ts>"}` where the object type has metadata: 4 meters (still active) with 8 products and 8 prices, about 55 customers, about 58 subscriptions (all cancelled), credit grants, finalized invoices (the 6 open ones were voided), 12 open Checkout Sessions (they expire on their own), about 50 PaymentIntents (13 succeeded test charges of 5.00 USD, 4.00 GBP or 6.50 SGD; the rest sit in `requires_action` or `requires_payment_method`), 4 active alerts, one SetupIntent per subscription. Nothing else in the account was read except `GET /v1/account` and one `events.list` filtered to `billing.alert.triggered`. Run 4 ids for a look in the Dashboard: meter `mtr_test_61VvUUwIVCU40bQEG41SPssUg5KMW1yC`, usage price `price_1Um6XaSPssUg5KMWL9MRLr2e`, US customer `cus_Vnhx8HdXPVG5pf`, its closing invoice `in_1Um6YlSPssUg5KMW840b2Nfc` (paid by 400c of credits), the two double-billed invoices `in_1Um6YrSPssUg5KMW4HWEaVym` and `in_1Um6ZwSPssUg5KMWpnIkbQ8p`.
