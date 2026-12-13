# Tab on Stripe Billing: build path

Verified against live docs.stripe.com `.md` pages on 13 Dec 2026 (current API version shown in the API reference: `2026-11-18.endive`). Source keys like [S3] resolve in the list at the bottom. Anything marked UNVERIFIED was not confirmed in a doc I read today.

## 0. Four findings that change the plan

1. **Stripe now ships the "tab" idea, but only on stablecoin rails.** MPP sessions: "A session lets an agent authorise a maximum amount up front, then pay for only what it uses", charged "in increments as small as 0.000001 USDC" and settled to the Stripe balance in whole cents [S21]. A Stripe judge will know this. Tab's defensible position is: the same authorize / meter / settle / release primitive for prepaid **fiat Billing credits bought in local currency**, ending in a Stripe invoice. Say so before they do.
2. **Stripe's own docs document the gap for basic Billing.** "Credits are only reconciled at invoice time. Customers can exceed their balance during the cycle." Prepaid drawdown in real time and real-time usage visibility are both marked unsupported for basic usage-based billing [S9]. Quote this in the pitch.
3. **Metronome is now a Stripe product and callable with the Stripe sandbox key.** Docs label Billing Meters "Not Recommended" for new integrations and call Metronome "Stripe's primary usage-based billing platform" [S2][S9]. `curl https://api.metronome.com/v1/customers -H "Authorization: Bearer $STRIPE_SECRET_KEY"` auto-creates a linked Metronome sandbox from an `sk_test_` key [S10]. Whether that counts as "Stripe Billing" under the hackathon rule is the organizers' call: ask them (one minute). Recommendation: stay on Meters + Credit Grants regardless. It is unambiguously inside the rule, visible in the Dashboard, and works with Checkout and Adaptive Pricing, which Metronome does not (Adaptive Pricing and Dashboard unsupported, Checkout limited) [S9]. Prepare an answer to "why not Metronome?".
4. **The v2 meter event stream is live mode only** [S1]. In a sandbox use v1 `POST /v1/billing/meter_events`.

Pitch-safe wording of the gap: "Stripe Billing credits settle at invoice time, so a customer can overdraw mid-task. Stripe's only authorize-a-ceiling primitive is MPP sessions, which is stablecoin-only. Tab brings that to prepaid credits paid for by card or local methods." Whether Metronome has per-task holds: UNVERIFIED (I found real-time burndown, spend thresholds and auto-recharge [S11], no hold or reservation feature, but did not search exhaustively).

## 1. Usage: meters and meter events

| Item | Fact | Source |
|---|---|---|
| Create meter | `POST /v1/billing/meters` with `display_name`, `event_name`, `default_aggregation[formula]=sum` (also count, last), `customer_mapping[type]=by_id`, `customer_mapping[event_payload_key]=stripe_customer_id`, `value_settings[event_payload_key]=value` | [S2] |
| Send event (v1) | `POST /v1/billing/meter_events` with `event_name`, `payload[stripe_customer_id]`, `payload[value]`, optional `identifier`, `timestamp` | [S1][S28] |
| Value | "accepts decimal values"; decimals also supported on invoices | [S1] |
| Timestamp | within past 35 calendar days, at most 5 minutes in the future | [S1] |
| Dedup | `identifier` uniqueness enforced "within a rolling period of at least 24 hours" | [S28] |
| Rate limit, live | 1000 calls/s per account, separate from the global limit, plus one concurrent call per customer per meter | [S1] |
| Rate limit, sandbox | meter events count toward the global limit, which is 25 requests/s in a sandbox | [S1][S19] |
| v2 stream | `POST /v2/billing/meter_event_session` (token valid 15 minutes), then `POST /v2/billing/meter_event_stream`; up to 10,000 requests/s, 100 events per request. "This works in live mode only." | [S1][S28] |
| Readability | "Stripe processes meter events asynchronously, so aggregated usage in meter event summaries and on upcoming invoices might not immediately reflect recently received meter events." No latency figure is published: UNVERIFIED. | [S1] |
| Summaries | `GET /v1/billing/meters/{id}/event_summaries` with `customer`, `start_time`, `end_time` (all required, minute-aligned), optional `value_grouping_window=hour\|day`; returns `aggregated_value` | [S28] |
| Errors | bad events fail silently unless you listen to thin events `v1.billing.meter.error_report_triggered` and `v1.billing.meter.no_meter_found` | [S1] |

Sub-cent pricing: `unit_amount_decimal` "accepts a decimal value in the smallest currency unit with at most 12 decimal places" [S28]. So $0.000003 per token is `unit_amount_decimal=0.0003` (cents). Per-package alternative: `unit_amount=4` with `transform_quantity[divide_by]=100`, `transform_quantity[round]=up` [S2].

Required setup for metered usage: Price with `recurring[usage_type]=metered`, `recurring[interval]`, `recurring[meter]=mtr_...`, then `POST /v1/subscriptions` with `customer` and `items[0][price]` [S2]. With `billing_mode=flexible` the first invoice omits metered lines; classic mode creates a zero-value line [S2] (param shape `billing_mode[type]=flexible` is from memory; confirm in [S28]).

## 2. Prepaid credits

- Create: `POST /v1/billing/credit_grants` with `customer`, `name`, `amount[type]=monetary`, `amount[monetary][value]`, `amount[monetary][currency]`, `applicability_config[scope][price_type]=metered`, `category=paid|promotional` (default paid), optional `effective_at`, `expires_at`, `priority` (0 highest, 100 lowest, default 50), `metadata` [S4][S28]. Price-level scope is supported [S3] (shape `applicability_config[scope][prices][0][id]` is from memory). `billable_items` scope is preview only [S4].
- Application order across grants: priority, then earliest expiry, then promotional before paid, then effective date, then created date [S3].
- When applied: "Credits apply to invoices only at the time of finalisation", after discounts, before taxes and the customer invoice balance [S3].
- Eligibility: only subscription items on metered prices that report through Meters. Not one-off invoices, not licensed lines, not legacy usage records. Grant currency must match invoice currency [S3].
- Limit: 100 unused grants per customer [S3].
- Balance: `GET /v1/billing/credit_balance_summary` with `customer`, `filter[type]=applicability_scope`, `filter[applicability_scope][price_type]=metered` (or `filter[type]=credit_grant` plus `filter[credit_grant]`); returns `available_balance` and `ledger_balance` [S4][S28].
- Transactions: `GET /v1/billing/credit_balance_transactions` with `customer`, `credit_grant` [S4].
- Void (only if never applied) and expire endpoints exist [S3]; paths `POST /v1/billing/credit_grants/{id}/void` and `/expire` are from memory.
- Webhooks: `billing.credit_grant.created`, `billing.credit_grant.updated`, `billing.credit_balance_transaction.created` [S28].
- Voiding an invoice reinstates applied credits; a credit note does not [S3].
- **Hold, reserve, real-time block: none exists.** Confirmed. No such API in the credit grant reference [S28], and the comparison page states customers can exceed their balance during the cycle [S9]. The available balance only moves at finalization (it can show zero while credits sit on a draft invoice) [S3]. The hold ledger must be yours.
- Prohibited uses: credits may not be stored value, gift cards, or usable for third parties [S3]. Do not pitch Tab's balance as a general wallet.

## 3. Billing alerts

- GA type: `usage_threshold` only (the sole enum value in the API reference) [S28]. Spend alerts and credit balance alerts are early access by signup [S5][S6].
- Create: `POST /v1/billing/alerts` with `alert_type=usage_threshold`, `title`, `usage_threshold[meter]`, `usage_threshold[gte]` (usage units, not money), `usage_threshold[recurrence]=one_time`, optional `usage_threshold[filters][0][type]=customer` and `usage_threshold[filters][0][customer]` [S5].
- Event: `billing.alert.triggered` [S5][S28].
- Latency: not documented. Alerts are evaluated "when you report usage data" and meter processing is async, so treat as seconds-plus and never use for enforcement. UNVERIFIED.
- Limits: 25 alerts per meter and customer pair; fires once per customer; evaluation includes usage reported before the alert existed; "Alerts currently don't work with test clocks" [S5].
- Related: `billing_thresholds[amount_gte]` on a subscription (minimum 50 currency units) issues an invoice at a monetary threshold, slightly late by design [S6][S7].

## 4. Top-up through Checkout in local currency

- **No built-in top-up or auto-recharge for Billing credits.** The documented pattern is: collect payment, listen for the paid webhook, create the grant yourself [S4]. Native credit purchase in Checkout (`items[0][type]=metronome_commit`) and auto-recharge exist only for Metronome, in private preview [S30][S11].
- Flow: `POST /v1/checkout/sessions` (`mode=payment`) then on `checkout.session.completed` create the credit grant, idempotently. Also handle `checkout.session.async_payment_succeeded` for delayed methods [S28].
- Adaptive Pricing [S12]: works in sandbox and live; toggle at dashboard.stripe.com/settings/adaptive-pricing; per-session param `adaptive_pricing[enabled]=true` appears in [S30]. Customer pays a 2 to 4% conversion fee, merchant pays 0%; rate guaranteed 24 hours. The session stays in your integration currency and the event carries `presentment_details.presentment_amount` and `presentment_currency`.
- Adaptive Pricing limits [S12][S29]: not available with Elements on the PaymentIntents API; not applied when `capture_method=manual`; not applied for a currency already in the price's `currency_options`; the price currency must be one of your settlement currencies. "Adaptive Pricing only supports Indian businesses that accept international payments."
- Simulating a foreign customer: `customer_email=test+location_FR@example.com` (any ISO country), or a Customer whose email has that suffix [S12][S18].
- Manual multi-currency: `currency_options[eur][unit_amount]=...` on the Price; Checkout picks the customer's currency automatically, or force it with `currency=eur` on the session. With manual prices the session's `currency` and `amount_total` are in the local currency [S13].
- Local methods unlocked by local currency include iDEAL, Bancontact, BLIK, Pix, SEPA Debit, UPI and others [S12]; enable them in Dashboard payment method settings.

## 5. Literal auth and capture

- Authorize only: `capture_method=manual` on a PaymentIntent, or `payment_intent_data[capture_method]=manual` on a Checkout Session. Status becomes `requires_capture`; event `payment_intent.amount_capturable_updated` [S14].
- Capture: `POST /v1/payment_intents/{id}/capture` with `amount_to_capture`. "A partial capture automatically releases the remaining amount." Only one capture for most payments [S14].
- Window (online cards): Visa 7 days customer-initiated, 5 days merchant-initiated (exactly 4 days 18 hours); Mastercard, Amex, Discover 7 days. Read `payment_method_details.card.capture_before` on the charge [S14].
- Minimums by settlement currency: 0.50 USD, 0.50 EUR, 0.30 GBP, 0.50 INR, 50 JPY, 0.50 SGD, 2.00 AED [S16].
- Can a card hold back a tab? Yes, as a second funding mode for tabs above the minimum charge: hold the limit, at close capture the used amount and convert it to a credit grant so the invoice path stays identical. Constraints: single capture, 7-day window, no Adaptive Pricing [S12], no UPI (manual capture unsupported) [S17], and usage under the minimum cannot be captured.

## 6. India account constraints

- Check first: `GET /v1/account` and read `country` and `default_currency`.
- Stripe India is invite only [S15].
- Every international payment needs customer name, billing address with ISO country code, and a charge description (plus shipping address for goods): "You must provide this information to prevent the payment from failing" [S15]. In Checkout: `billing_address_collection=required` and `payment_intent_data[description]`. Enforcement inside a sandbox is not stated: assume enforced.
- Without export opt-in "you can only make export charges in a sandbox", so the sandbox is fine [S15].
- "International card payments require 2-factor authentication using 3D Secure" [S15]. Expect a 3DS step in Checkout.
- Payouts are in INR [S15], so Adaptive Pricing needs INR-denominated prices on an India account [S12].
- UPI: eligible business locations are AT, AU, BE, CA, CH, DE, FR, GB, SG, US and other European countries. India is not listed. Customers are in IN, presentment INR, minimum 1.00 INR, maximum 100,000 INR, no manual or partial capture [S17]. So an India sandbox cannot offer Stripe UPI; a US, EU or SG sandbox can, to Indian customers.
- Link is not available in India [S29]. Cards accepted in India: Visa, Mastercard, Amex, debit [S16]. Minimum charge 0.50 INR [S16].
- Machine payments: stablecoins are for US businesses (not New York), other countries by email request; SPTs are US, Canada and select European countries [S20][S24]. India availability: UNVERIFIED, assume no.
- Meters, credit grants, alerts on India accounts: no restriction found in any page read. UNVERIFIED; one `POST /v1/billing/meters` call settles it.

## 7. Agent-facing surface

| Surface | State today | Sandbox | Source |
|---|---|---|---|
| MCP server | Remote at `https://mcp.stripe.com`, OAuth or agent API keys; OAuth consent can grant sandboxes. `claude mcp add --transport http stripe https://mcp.stripe.com/` | Yes | [S27] |
| Agent plugins, skills, CLI | `stripe agent setup` installs plugin (MCP plus skills) | Yes | [S26][S27] |
| Agent Toolkit SDK | Not listed on the current agents pages; UNVERIFIED whether still maintained | Unknown | [S26] |
| Token billing | Now "Bill for LLM tokens using Metronome", public preview, needs a Metronome account | Via Metronome sandbox | [S25] |
| MPP charge and sessions | Sessions authorize a ceiling and charge sub-cent; minimum settlement 0.01 USDC; card via SPT minimum $0.50. Needs `POST /v1/crypto/deposit_addresses` with `Stripe-Version: 2026-07-29.preview` | `npx mppx validate` runs roundtrips against a sandbox server on Tempo testnet; account eligibility gating in sandbox UNVERIFIED | [S20][S21][S22] |
| x402 | USDC on Base; sandbox uses Base Sepolia and the public facilitator `https://x402.org/facilitator` | Yes if stablecoins are enabled on the account | [S23] |
| Shared Payment Tokens | Scoped grant with `usage_limits[max_amount]`, `[currency]`, `[expires_at]`; test helper `POST /v1/test_helpers/shared_payment/granted_tokens` with `Stripe-Version: 2026-09-30.preview` | Yes where the country is supported | [S24] |

Most useful today: MCP server (cheap, visible). Two-minute probe for the rest: call `POST /v1/crypto/deposit_addresses -d network=tempo` with the preview header. If it returns an address, MPP sessions are open to you. If it errors, mirror MPP semantics yourself: return HTTP 402 with a JSON challenge when a tab's hold is exhausted.

Framing that helps: an SPT is Stripe's own "don't give your agent a credit card" (scoped amount, expiry) but carries the $0.50 card minimum [S20]. SPT or Checkout funds the tab; Tab authorizes the sub-cent usage.

## 8. Demo tooling

- Test cards [S18]: US 4242424242424242, IN 4000003560000008, GB 4000008260000000, DE 4000002760000016, FR 4000002500000003, JP 4000003920000003, SG 4000007020000003, AE 4000007840000001, BR 4000000760000002, MX 4000004840008001, AU 4000000360000006. Insufficient funds 4000000000009995, generic decline 4000000000000002.
- Webhooks: `stripe listen --forward-to localhost:4242/webhook`. Add `--all-thin` to see meter error events [S1]. The alerts guide uses `stripe listen --all-snapshot --forward-to ...` and requires CLI v1.51.0 or later [S5].
- Test clocks: sandbox only [S33]; alerts do not work with them [S5]. Not needed for this flow. Skip.
- Instant bill: `POST /v1/invoices/create_preview` with `subscription=sub_...` [S2]. Previews can show credits, but those "might change if a finalised invoice uses them first" [S3], and they lag meter events [S2].

## (a) Golden path: ordered API calls

Design: one Tab is one Subscription on the metered price. Open creates it, close cancels it with a final invoice. The hold lives in your database; Stripe holds the money (grants), the usage (meter events) and the settlement (invoice).

Setup, once:
1. `GET /v1/account` (country, default currency).
2. `POST /v1/billing/meters`: `display_name=Tab usage`, `event_name=tab_usage`, `default_aggregation[formula]=sum`, `customer_mapping[type]=by_id`, `customer_mapping[event_payload_key]=stripe_customer_id`, `value_settings[event_payload_key]=value`.
3. `POST /v1/prices` (usage): `currency=usd`, `unit_amount_decimal=0.0003`, `billing_scheme=per_unit`, `recurring[usage_type]=metered`, `recurring[interval]=month`, `recurring[meter]=mtr_...`, `product_data[name]=Agent work units`.
4. `POST /v1/prices` (credit pack): `currency=usd`, `unit_amount=500`, `product_data[name]=Tab credits`, plus `currency_options[eur][unit_amount]`, `[gbp]`, `[inr]`, `[jpy]` with amounts you choose.
5. `stripe listen --forward-to localhost:4242/webhook`.

Run:
6. `POST /v1/customers`: `name`, `email=test+location_FR@example.com`, `address[line1]`, `address[city]`, `address[postal_code]`, `address[country]`.
7. Top up: `POST /v1/checkout/sessions`: `mode=payment`, `customer`, `line_items[0][price]=<pack>`, `line_items[0][quantity]=1`, `success_url`, `billing_address_collection=required`, `payment_intent_data[description]=Prepaid usage credits`, `metadata[credit_cents]=500`. Pay with the FR card.
8. Webhook `checkout.session.completed` (paid) then `POST /v1/billing/credit_grants`: `customer`, `name=Top-up <session id>`, `amount[type]=monetary`, `amount[monetary][value]=500`, `amount[monetary][currency]=usd`, `applicability_config[scope][price_type]=metered`, `category=paid`, `metadata[checkout_session]`, header `Idempotency-Key: grant-<session id>`. Show "paid EUR x, received USD 5.00 credits" from the session's local amount or `presentment_details`.
9. Open tab: `GET /v1/billing/credit_balance_summary` (filter as in section 2). Spendable = `available_balance` minus open holds in your ledger. Insert hold. Then `POST /v1/subscriptions`: `customer`, `items[0][price]=<usage>`, `metadata[tab_id]`, `metadata[tab_limit_cents]`.
10. Optional Stripe-side signal: `POST /v1/billing/alerts` with `usage_threshold[gte]=<limit in units>` filtered to the customer.
11. Meter: per unit of work, check `used + cost <= limit` in your ledger synchronously, then `POST /v1/billing/meter_events`: `event_name=tab_usage`, `payload[stripe_customer_id]`, `payload[value]`, `identifier=<tab_id>-<seq>`. Send sequentially per customer, batched about once a second.
12. Limit hit: your gateway returns HTTP 402 with tab id, used, limit, approve URL, top-up URL. `billing.alert.triggered` arrives later as confirmation.
13. Approve more: raise the hold if spendable allows (update subscription metadata, create a higher alert). Otherwise repeat steps 7 and 8, then raise.
14. Close, step one: stop usage, then poll `POST /v1/invoices/create_preview` (`subscription=sub_...`) until the metered quantity equals your ledger total.
15. Close, step two: `DELETE /v1/subscriptions/{id}` with `invoice_now=true`. "Will generate a final invoice that invoices for any un-invoiced metered usage" [S28].
16. Read the invoice (`latest_invoice`). If `status=draft`, `POST /v1/invoices/{id}/finalize`. Credits apply at finalization, amount due becomes zero.
17. Release: delete the hold; released amount = limit minus credits actually applied. Read `GET /v1/billing/credit_balance_transactions` and the balance summary for the after state.
18. Show `hosted_invoice_url`. The Dashboard invoice shows a "Credit grant applied" line [S4].

Fallback if steps 15 and 16 misbehave: show the preview invoice from step 14 as the bill.

## (b) Gotchas that could burn 30 minutes

1. Async meters at close. Non-cycle invoices "reflect only the usage accrued up to the point the invoice is created" [S8]. Cancel too early and the final invoice is short. Poll first (step 14).
2. The cancel-time invoice may sit in draft for the default 1 hour grace period [S8]. Whether it auto-finalizes immediately is UNVERIFIED. Finalize explicitly.
3. Usage is per customer and meter, not per subscription. Two open tabs for one customer on the same price would both bill the same usage. Allow one open tab per customer.
4. v2 meter event stream does not work in a sandbox [S1].
5. Credits never apply to one-off invoices [S3]. Without a subscription on a meter-backed price, the grant does nothing. Grant and price currency must match.
6. Wrong `event_name` or a missing `stripe_customer_id` is accepted, then dropped asynchronously. You only see it on thin events [S1].
7. India account: missing name, address or description fails the payment; 3DS on international cards; Adaptive Pricing needs INR prices; no UPI, no Link [S15][S12][S17][S29].
8. Adaptive Pricing silently does nothing with `capture_method=manual`, with a matching `currency_options` entry, or when the price currency is not a settlement currency [S12].
9. Sandbox global limit is 25 requests/s and meter events count toward it [S1][S19]. A per-token event loop will 429.
10. Alerts are usage units, one-time, include earlier usage, cap at 25 per meter and customer [S5]. Use a fresh customer per demo run.
11. Summaries reject non-minute-aligned times [S28].
12. Top-up packs and card captures must clear the minimum charge for the settlement currency [S16].
13. Agent surfaces need preview API versions (`2026-07-29.preview`, `2026-09-30.preview`). Use a separate client so the main integration stays on the default version.
14. Invoice lines are in whole minor units, so sub-cent dust rounds at the invoice. Compute the release from Stripe's applied amount, not your ledger. Exact rounding rule UNVERIFIED.

## (c) Depth of Stripe usage, ranked

Must (about 80 minutes):
- Meter, metered Price with `unit_amount_decimal`, Subscription per tab. 15 min.
- Checkout top-up, webhook, idempotent paid Credit Grant. 20 min.
- Meter events with identifiers, hold ledger, 402 pause. 20 min.
- Close: cancel with `invoice_now`, finalize, invoice with credits applied, balance summary and transactions. 20 min.
- Stripe CLI forwarding. 5 min.

Should (about 40 minutes):
- Local currency: `currency_options`, location email, foreign test card, show local amount. 10 min. Adaptive Pricing toggle if the account qualifies. 5 min.
- Export fields on customer and session (mandatory on an India account). 5 min.
- Per-tab Billing Alert and `billing.alert.triggered`. 10 min.
- Live running bill from `invoices/create_preview` and meter event summaries. 10 min.
- Promotional welcome grant with `expires_at` and `priority` to show grant ordering. 5 min.

Could:
- Hold as a Stripe object: carve the hold into its own grant (`priority=0`, `expires_at` as the authorization window), expire and re-grant the remainder on close. 25 min.
- Card-hold-backed tab: manual capture, partial capture, convert to grant. 30 min.
- MPP sessions or SPT test helper, only if the two-minute probe passes. 30 to 45 min.
- Stripe MCP server attached to the sandbox so the agent reads its own invoice. 10 min.
- `billing_thresholds[amount_gte]` as a Stripe-native backstop invoice. 10 min.
- Metronome through the Stripe sandbox key, only if organizers approve. Unknown effort.

## Sources

- [S1] https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api
- [S2] https://docs.stripe.com/billing/subscriptions/usage-based/implementation-guide
- [S3] https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits
- [S4] https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits/implementation-guide
- [S5] https://docs.stripe.com/billing/subscriptions/usage-based/alerts
- [S6] https://docs.stripe.com/billing/subscriptions/usage-based/monitor
- [S7] https://docs.stripe.com/billing/subscriptions/usage-based/thresholds
- [S8] https://docs.stripe.com/billing/subscriptions/usage-based/configure-grace-period
- [S9] https://docs.stripe.com/billing/subscriptions/usage-based/compare-metronome
- [S10] https://docs.stripe.com/billing/secret-keys
- [S11] https://docs.stripe.com/billing/how-metronome-works-with-stripe
- [S12] https://docs.stripe.com/payments/currencies/localize-prices/adaptive-pricing?payment-ui=stripe-hosted
- [S13] https://docs.stripe.com/payments/checkout/localize-prices/manual-currency-prices?payment-ui=stripe-hosted
- [S14] https://docs.stripe.com/payments/place-a-hold-on-a-payment-method
- [S15] https://docs.stripe.com/india-accept-international-payments
- [S16] https://docs.stripe.com/currencies
- [S17] https://docs.stripe.com/payments/upi
- [S18] https://docs.stripe.com/testing
- [S19] https://docs.stripe.com/rate-limits
- [S20] https://docs.stripe.com/payments/machine
- [S21] https://docs.stripe.com/payments/machine/mpp/sessions
- [S22] https://docs.stripe.com/payments/machine/mpp
- [S23] https://docs.stripe.com/payments/machine/x402 and https://docs.stripe.com/payments/machine/x402/quickstart
- [S24] https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens?agent-seller=seller
- [S25] https://docs.stripe.com/billing/token-billing
- [S26] https://docs.stripe.com/agents and https://docs.stripe.com/agents/how-it-works
- [S27] https://docs.stripe.com/mcp
- [S28] API reference: https://docs.stripe.com/api/billing/meter-event/create , https://docs.stripe.com/api/billing/meter-event-summary/list , https://docs.stripe.com/api/v2/billing-meter-stream , https://docs.stripe.com/api/billing/credit-grant/create , https://docs.stripe.com/api/billing/credit-balance-summary/retrieve , https://docs.stripe.com/api/billing/alert/create , https://docs.stripe.com/api/prices/create , https://docs.stripe.com/api/subscriptions/create , https://docs.stripe.com/api/subscriptions/cancel , https://docs.stripe.com/api/events/types
- [S29] https://docs.stripe.com/llms.txt
- [S30] https://docs.stripe.com/payments/checkout/metronome-credit-purchases
- [S33] https://docs.stripe.com/billing/testing/test-clocks

## Unverified, in one place

Meter aggregation latency; alert latency; whether the `invoice_now` invoice auto-finalizes; invoice rounding of sub-cent totals; export-field enforcement inside a sandbox; Meters, credits and alerts availability on India accounts; MPP, x402 and SPT availability in an India sandbox; Agent Toolkit SDK status; whether Metronome offers holds; parameter shapes recalled from memory (`billing_mode[type]`, `applicability_config[scope][prices][0][id]`, credit grant void and expire paths); the meter event stream host name.
