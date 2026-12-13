# 02 - Kill-check and positioning for "Tab"

Checked on 13 Dec 2026. Written fast, during the build window.

## How to read the evidence

- **[F]** = I fetched and read the page today.
- **[S]** = I only saw a search-engine extract of the page today. All `docs.stripe.com` pages are [S]: the fetch tool refused that domain in this session and the Firecrawl helper had no key, so nothing on Stripe's docs site was read in full. Re-open those pages yourself before quoting them on stage.
- **[M]** = from memory of long-standing, well-known behaviour. Not re-checked today.
- **UNVERIFIED** = I could not confirm it. Do not say it to a judge as fact.

## Bottom line (read this first)

**Tab as pitched is a feature, not a company, and its core primitive is not new.** "Reserve a limit, meter against it, settle actual usage, release the rest" already ships in at least four places, and Stripe has publicly named the pattern:

1. **Schematic** ships credit leases and reservations (reserve, settle or commit, release) [F].
2. **Autumn** ships a `lock` on its check call plus `balances.finalize` to confirm or release [F].
3. **MPP sessions** (Stripe + Tempo) let an agent authorize a maximum up front and pay only for what it uses, with the unused deposit returned [S][F].
4. **x402 `upto`** (Coinbase, April 2026) lets a client authorize a maximum and the server settle the actual amount [S].
5. **Stripe's own guide** for AI billing (last updated 19 April 2026) tells businesses to reserve expected cost before running an action and compares it to card pre-authorization [F].

What is still open: **Stripe Billing itself has no hold or reservation on credit grants** (none found, [S]), and the fiat, local-currency, buyer-approves-more version of a session does not appear in anything I read. That gap is real but thin. It is a good hackathon project if reframed. It is not yet a defensible company.

The teammate who suspects the idea is weak is **right about novelty and defensibility** and **wrong about the problem**: five independent implementations in 2026 are evidence that the problem is real.

---

## (a) Overlap table

"Tab's difference" means what the planned build would do. It is only true if you actually build it.

### Stripe native

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| Stripe Billing credits (credit grants) | Prepaid or promotional credits for a customer. They apply to metered subscription items on the invoice, after discounts and before tax. A Credit Balance Summary reports a ledger balance and an available balance. No hold or reservation found. [S] | Medium (this is Tab's substrate) | Reserves a slice of the balance before work starts, per task, with a limit the buyer sets | https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits |
| Stripe Billing alerts and billing thresholds | Usage-threshold alerts fire a `billing.alert.triggered` event. Spend and credit-balance alerts exist in the API objects, and the docs page appears to gate them behind an access request. A billing threshold can trigger an invoice. Stripe notifies; it does not block usage. The docs say amounts can end up slightly above the threshold. [S] | Medium | Checks before the work runs instead of notifying after usage is recorded, so the task in flight is already funded | https://docs.stripe.com/billing/subscriptions/usage-based/alerts-and-thresholds and https://docs.stripe.com/api/billing/alert |
| Stripe Entitlements | Turns product features on or off for a customer. Not a quantity or balance check. [M] | Low | Balance-aware, per-task limits | https://docs.stripe.com/billing/entitlements |
| Stripe guide: "AI companies and usage-based billing" (updated 19 Apr 2026) | Recommends credit reservations before a usage-generating action, hard and soft limits, and circuit breakers for agent loops, enforced at execution time. It presents these as things the business builds, not as a Stripe feature. Stripe's words: "This mirrors credit card preauthorisation and is the right mental model for AI billing." [F] | High as an idea, zero as a product | Tab is an implementation of what this guide tells you to build | https://stripe.com/resources/more/ai-companies-and-usage-based-billing |
| Manual-capture PaymentIntent (real card auth and capture) | Authorize an amount on a card, capture less, the rest is released. [M] | Medium (it is the literal model) | Sub-cent increments, amounts under the card minimum, payment methods with no separate auth and capture, no card-authorization expiry window (all [M], check before claiming) | https://docs.stripe.com/payments/place-a-hold-on-a-payment-method |
| Stripe Issuing for agents | Cards for agents with spending controls. A private-preview guide covers funding MPP flows with an Issuing card through a scoped Shared Payment Token. [S] | Low to medium (this is the "give your agent a card" option your one-liner argues against) | Metered usage at one vendor against that vendor's credits, not card purchases at merchants | https://docs.stripe.com/issuing/agents and https://docs.stripe.com/issuing/agents/programmatic-checkout |

### Metronome (Stripe-owned)

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| Prepaid balance thresholds and auto-recharge | Recharges a prepaid balance when it falls below a threshold. Minimum threshold $5; recharge-to must be at least $10 above it. Runs asynchronously. ACH not supported for auto-recharge. [S] | Medium | Explicit buyer approval at the limit instead of a silent recharge; tabs smaller than $5; top-up through Checkout in local currency | https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/prepaid-balance-thresholds |
| Spend threshold billing | The vendor sets a spend threshold. Reaching it triggers a payment attempt, to limit uncollected revenue. The page describes a payment attempt, not blocking. No hold or reservation concept. [F] | Low to medium | Buyer-set limit on prepaid funds, so nothing is uncollected | https://docs.metronome.com/guides/customers-billing/optimize-customer-experience/set-customer-spend-control.md |
| Threshold notifications and streaming alerts | Notifications for low credit balance, low commit balance, spend and usage thresholds. Streaming alerts are in private beta with evaluation windows as low as one minute; sub-minute is described as a future path. No latency SLA found. The prepaid launch guide advises keeping the balance in your own system for fast checks. [F][S] | Medium | Synchronous per-event check and a reservation, rather than a minute-scale alert | https://docs.metronome.com/guides/customers-billing/set-up-notifications/streaming-alerts.md and https://docs.metronome.com/launch-guides/prepaid-credits/ |

### Agent payment rails

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| **MPP sessions (Stripe + Tempo)** | Agent deposits into an on-chain escrow (a payment channel), signs off-chain cumulative vouchers per unit of work, and on close the unused deposit goes back to the agent's wallet. Two on-chain transactions per session. Stripe's guide settles accrued usage to the Stripe balance through a PaymentIntent, rounds down to the cent, and its example uses USDC on Tempo in steps of 0.000001. The Tempo post (2 Apr 2026) covers stablecoins only and does not describe topping up mid-session. Release status on Stripe is unclear (page tagged "Frontier"; MPP described as private preview): UNVERIFIED. [S][F] | **High** | Fiat prepaid credits in the buyer's local currency, no wallet or stablecoin; a human approve-more or top-up step when the limit is hit; fits vendors already on Stripe Billing | https://docs.stripe.com/payments/machine/mpp/sessions and https://tempo.com/blog/mpp-sessions/ |
| **x402 `upto` scheme (Coinbase)** | Launched April 2026. Client authorizes a maximum, server settles the actual amount (at most the maximum) through Permit2. EVM networks only. [S] | **High**, per request | A tab that spans many requests and a whole task; fiat; pause and approve | https://docs.cdp.coinbase.com/x402/support/faq.md and https://docs.base.org/build-on-base/accept-payments/settle-usage-based-payments and https://cointelegraph.com/news/coinbase-x402-rolls-out-usage-based-pricing-agentic-ai |
| MPP charge intent, Stripe machine payments, MCP monetization | One-time pay-per-call payments by agents. [S] | Low to medium | Aggregates sub-cent usage across a task instead of paying per call | https://docs.stripe.com/payments/machine/mpp and https://docs.stripe.com/agentic-commerce/monetize-mcp |
| ACP Shared Payment Tokens | Token scoped to one seller, with a maximum amount (set to the transaction total) and an expiry. Private preview API version. [S] | Low to medium | Metered drawdown over time, not a single capped charge | https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens |
| Google AP2 mandates | Intent mandate (pre-authorization with price limits and timing), cart mandate, payment mandate. Launched Sept 2025. [S] | Low to medium | Metering and settlement; AP2 is proof of authorization for purchases | https://techcrunch.com/2025/09/16/google-launches-new-protocol-for-agent-driven-purchases |
| Visa Intelligent Commerce, Mastercard Agent Pay | Network tokens for agents, reportedly with spending limits. Only thin third-party sourcing found. UNVERIFIED in detail. | Low | Usage metering | https://fidoalliance.org/building-the-trust-layer-for-agentic-payments-with-ap2-and-verifiable-intent/ |
| Skyfire | Caps on agent spend per transaction and over time; an overspend attempt pings a human for review (2024 report). [S] | Medium (human approval at the limit is taken) | Metering against a vendor's Stripe credits | https://techcrunch.com/2024/08/21/skyfire-lets-ai-agents-spend-your-money |
| Nevermined | Delegated cards with spending limits, time windows and merchant restrictions; real-time metering and credits. Source is the vendor's own blog. [S] | Medium | Stripe-native, no second ledger for the vendor | https://nevermined.ai/blog/ai-agent-card-issuance-spending-rules |
| Crossmint | Agent wallets with spending caps, approved counterparties, time windows, revocation. Secondhand, from a competitor's comparison post. [S] | Low to medium | Usage metering and settlement | https://nevermined.ai/blog/crossmint-vs-skyfire-vs-coinbase-x402 |
| Payman | Agents paying humans; spend limits mentioned in passing only. [S] | Low | n/a | https://www.cbinsights.com/compare/payman-ai-vs-skyfire |
| Paid | No results found today. UNVERIFIED. | Unknown | Unknown | none |

### Billing vendors

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| **Schematic credit holds** | Two mechanisms. **Leases**: acquire, extend, commit, release; one active lease per company and credit type; partial grants reported in `granted_amount`; default five-minute expiry with auto-release. **Reservations**: reserve, settle, release; all-or-nothing (402 if the balance is short); default one minute, up to 24 hours; cannot be extended; refunded if unsettled at expiry. Also a combined check-and-reserve call. Balance shows remaining, reserved and settled. Aimed at concurrent AI agents. The page describes no payment collection, top-up checkout or multi-currency, and says credits billed through an external provider get a plain check with no reservation. [F] | **High (closest match)** | Buyer-visible, buyer-set limit; approve-more and local-currency top-up at the limit; built on Stripe credit grants rather than a separate credit system | https://docs.schematichq.com/billing/credit-holds |
| **Autumn** | `check` returns `allowed` and the balance; `send_event` does check and track atomically. A `lock` object on check reserves units up front, then `balances.finalize` confirms or releases. An unfinalized lock with no expiry is confirmed after 24 hours. Billing controls include spend limits, usage limits and auto top-ups. [F] | **High** | Same as above: the buyer-facing tab and the approve-more step, on Stripe's own credits | https://docs.useautumn.com/api-reference/core/check |
| Stigg | Real-time credit check in the request path; hard limit blocks, soft limit allows and tracks overage; states no overdraft. Stigg 2.0 (announced 28 June 2026) claims decisions in under five milliseconds (vendor claim). No reservation or release semantics found: UNVERIFIED either way. [S] | Medium to high | Reservation for work in flight; buyer approval; Stripe-native | https://www.stigg.io/product/ai-credits-engine and https://www.prnewswire.com/il/news-releases/stigg-2-0-decides-what-every-ai-request-is-allowed-to-cost-in-under-five-milliseconds-302814528.html |
| Orb | Prepaid credits drawn down as usage is ingested; balance API, balance webhooks, threshold alerts. No reservation found. [S] | Medium | Reservation, pause and approve | https://docs.withorb.com/product-catalog/prepurchase |
| Lago wallets | Wallet balance updates at invoice finalization. A premium "ongoing balance" is a near-real-time estimate refreshed every minute. No reservation found. [S] | Low to medium | Synchronous enforcement and reservation | https://docs.getlago.com/guide/wallet-and-prepaid-credits/overview.md |
| OpenMeter | Grants on metered entitlements with priority burn-down; the entitlement value call returns `hasAccess` and the balance; grant events are not sub-minute precise. No reservation found. [S] | Medium | Reservation, settle, release | https://openmeter.io/docs/billing/entitlements/grant |
| Flexprice | Wallets with a settled balance and a real-time ongoing balance; low-balance alerts by webhook; auto top-up at a threshold. No reservation found. [S] | Medium | Reservation, buyer approval | https://docs.flexprice.io/docs/wallet/balance-types and https://docs.flexprice.io/docs/wallet/auto-top-up |
| Polar | Meter credits benefit and a per-meter balance. Its docs say it does not block usage when the balance runs out; the app must check. [S] | Low to medium | Enforcement at all | https://polar.sh/docs/features/usage-based-billing/credits |
| Hand-rolled reservation ledgers | An open-source agent codebase documents a reserve, settle, release state machine with idempotency keys (secondhand summary). A 2026 InfoWorld piece describes the same flow as standard practice for credit pricing. [S] | High as a pattern | Packaging on Stripe | https://deepwiki.com/Intelligent-Internet/ii-agent/7.1-credit-ledger-and-reservation-system and https://www.infoworld.com/article/4254088/when-ai-pricing-moves-to-credits-billing-becomes-a-control-system.html |

### LLM gateways

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| LiteLLM budgets | USD budget caps per virtual key, user or team. [S] | Medium | Gateways cap the vendor's own LLM cost per key. They do not bill the vendor's customer, reserve for a task, settle, or release | https://docs.litellm.ai/docs/proxy/key_budgets |
| OpenRouter | Per-key credit limit with daily, weekly or monthly reset; requests are rejected once the limit is used. [S] | Medium | Same | https://openrouter.ai/docs/guides/overview/auth/api-keys |
| Portkey | Budget limits in USD or tokens on keys; docs say Enterprise plan only. [S] | Medium | Same | https://portkey.ai/docs/product/ai-gateway-streamline-llm-integrations/virtual-keys/budget-limits |
| Vercel AI Gateway | Budgets per team, project, API key or member, with refresh periods; excludes bring-your-own-key spend. [S] | Medium | Same | https://vercel.com/docs/ai-gateway/observability-and-spend/budgets |

### Prior art for the model itself

| Thing | What it does | Overlap | Tab's difference | Source |
|---|---|---|---|---|
| Diameter Credit-Control, RFC 4006 (Aug 2005), replaced by RFC 8506; 3GPP online charging | Defines credit control as checking credit, reserving it, deducting on completion and refunding reserved credit that is not used. Sessions grant units, report used units, and return the remainder at the end. [F] (3GPP details [M]) | **High: this is the model, 21 years old** | Nothing in the model. Only the domain (AI usage on Stripe) | https://www.rfc-editor.org/rfc/rfc4006 and https://www.rfc-editor.org/rfc/rfc8506.html |
| Card auth and capture; pre-authorization at fuel pumps, hotels, EV chargers | Hold a maximum, capture actual, release the rest. [M] | High as an analogy | Sub-cent units; prepaid credits rather than a card hold | https://docs.stripe.com/payments/place-a-hold-on-a-payment-method |

---

## (b) Verdict in plain words

**A feature. Not a weak hackathon project, but not a company as pitched.**

Why it is a feature:

1. **The primitive is shipped.** Schematic and Autumn have reserve, settle, release on credits today. MPP sessions and x402 `upto` have it on stablecoin rails. Real-time balance gating without reservation is table stakes (Stigg, Orb, Autumn, Flexprice, every LLM gateway).
2. **The platform owner has named it.** Stripe's own April 2026 guide describes the pattern and tells customers to build it. Stripe owns Metronome (streaming alerts in private beta, one-minute windows) and co-authored MPP sessions. A native hold on Billing credits is a plausible next step for Stripe. That is my inference, not a confirmed roadmap.
3. **No moat.** It is a ledger and a state machine. There is no data advantage, no network effect, and the model is a 2005 telecom standard.
4. **What is left is packaging:** a buyer-set tab, pause then approve then resume, local-currency top-up, all on Stripe-native credits.

Why it is still worth demoing today:

- The problem is validated by Stripe's own writing and by five 2026 implementations.
- It can score well on **depth of Stripe usage** (meters, credit grants, credit balance summary, alert webhooks, Checkout) and on **working demo** (the pause and resume moment is visual).
- **Originality** will read as medium to low to a judge who knows MPP sessions or Schematic, unless you frame it as the fiat bridge (section g).
- **Cross-border** is the weakest criterion for the idea as pitched. Fix that or lose a fifth of the scorecard.

What would make it a company: moving up from the vendor-side ledger to something Stripe, Metronome, Schematic and Autumn do not own. The only candidate I see is the **bridge between fiat Billing credits and agent sessions**. That space is crowded with giants (Stripe and Tempo, Coinbase, Google, Visa, Mastercard), so the honest odds are low.

---

## (c) The three differentiators you can truthfully claim

1. **Stripe-native, no second billing system.** Tab is a reservation layer on Stripe Billing's own meters and credit grants. Schematic, Autumn and Stigg run their own credit systems; Metronome is an enterprise contract. Stripe's guide says to build this yourself; Tab is that build. (True only if Stripe credit grants are the source of truth for funds and Stripe meters receive the settled usage.)
2. **The buyer holds the limit, and the limit is a conversation.** The customer or their agent opens the tab and sets the cap; at the cap the task pauses and asks for approval or a top-up, then resumes. Schematic's and Autumn's holds are vendor-internal concurrency guards (reservations of one minute to 24 hours, five-minute leases), and gateways and Stigg simply reject at the limit. Caveat: Skyfire already does human review on overspend for agent purchases, so claim this for metered usage, not for agent payments in general.
3. **Session semantics in fiat and local currency.** MPP sessions and x402 `upto` need a wallet and stablecoins. Tab gives the same authorize-a-maximum, pay-for-actual shape to buyers who top up by card or local methods in their own currency. I found no fiat or card-funded session flow in what I read (UNVERIFIED that none exists).

---

## (d) The five hardest judge objections

1. **"Isn't this just Stripe billing alerts, or Metronome auto-recharge?"**
   Alerts tell you after usage is recorded, and Stripe's docs say amounts can overshoot the threshold. Tab reserves before the work starts, so a running task is always funded; we still use alerts as a second line of defence.

2. **"Isn't this MPP sessions?"**
   Same shape, on purpose. MPP sessions escrow stablecoins on Tempo between an agent wallet and a service. Tab gives that shape to Stripe Billing customers who prepay in fiat and local currency, and we would rather be a fiat funding source for sessions than a rival to them.

3. **"Schematic and Autumn already ship credit holds."**
   Yes, and we say so first. Theirs are vendor-side concurrency controls inside a separate credit system; ours is a customer-visible spend authorization on Stripe's own credit grants with approve-more and top-up built in. The gap is narrow and we know it.

4. **"Why wouldn't Stripe build it?"**
   It probably will: Stripe's April 2026 guide already calls reservations the right model. If Stripe ships native holds we swap our ledger for theirs and keep the buyer-facing layer; until then every AI company on Stripe Billing hand-rolls this.

5. **"Where does the hold actually live, and what happens under concurrency or when you are down?"**
   In our ledger with an atomic decrement, not in Stripe; Stripe holds the money as credit grants and receives settled usage as meter events on close. We fail closed at the limit and use idempotency keys. The honest cost is a hop in the request path, which a lease model (reserve a chunk locally, extend at a low-water mark, as Schematic does) reduces.

Two more to rehearse:

- **"Why not a manual-capture PaymentIntent with partial capture?"** Card holds have a minimum amount and an expiry window, many local payment methods cannot do separate auth and capture, and sub-cent metering needs a ledger anyway. [M], verify before saying it.
- **"Are you holding customer money?"** No. Funds are already collected into the vendor's Stripe account as prepaid credits; a tab is an allocation of those credits, and release returns them to the customer's balance.

---

## (e) Claims you must NOT make

1. **"First to apply authorize-and-capture to usage billing"** or **"nobody does reservations."** False: Schematic, Autumn, MPP sessions, x402 `upto`, RFC 4006, and Stripe's own guide.
2. **"Stripe cannot see balances or alert in real time."** Stripe has usage alerts, spend and credit-balance alert types, and a balance summary with an available balance. Say instead: Stripe Billing has no reservation primitive.
3. **"A hold on Stripe credits"** or **"Stripe places a hold."** Stripe credit grants have no hold that I could find. The hold is in your ledger. Also avoid "escrow" and avoid "authorization" in the card-network sense.
4. **"Only the amount used is charged."** With prepaid top-ups the card was charged at top-up. The accurate line: only the amount used is drawn down, and the rest of the reservation returns to the balance.
5. **"An agent payment protocol"** or **"compatible with MPP or x402."** Tab is not a payment rail. Do not claim compatibility unless you build and show it.
6. **"Guaranteed no overdraft"** or any latency number. Only true if every usage event passes through an atomic check, and you have measured it. Schematic's own docs note that committing more than a lease covers can overdraw. Stigg publishes millisecond claims; you have none.
7. **"Real-time enforcement by Stripe."** Enforcement is yours. Stripe records usage and applies credits at invoice time.
8. **"Human approval when the agent hits its limit is new."** Skyfire reported this in 2024.
9. **"Sub-cent card payments."** Tab aggregates sub-cent usage against a prepaid balance. It does not make cards accept sub-cent charges. Note that Stripe's MPP sessions guide rounds settlement down to the cent.
10. **The fee line as a universal fact.** "$0.50 minimum and a 30-cent fixed fee" is US-style card pricing [M]. A Stripe judge in Bengaluru may correct you. Say "US standard card pricing" and check the India numbers before you speak. UNVERIFIED today.
11. Any wording that implies Stripe, Metronome or OpenAI endorses Tab.

---

## (f) Positioning next to Stripe's roadmap (complement, not competitor)

**"Stripe has shipped both halves. Tab joins them."**

- Half one: **Billing credits and alerts**. Fiat, global, but after the fact.
- Half two: **MPP sessions**. Pre-authorized and streamed, but stablecoin and wallet based.
- Tab: **session semantics for Billing credits**. Authorize a maximum, meter in sub-cents, pause and approve, settle actual, release the rest, funded by a local-currency Checkout top-up.

Lines that hold up:

- "Stripe told AI companies in April to build credit reservations themselves. We built it on Stripe so they do not have to."
- "Everything in Tab is a Stripe object: meter events, credit grants, alert webhooks, Checkout sessions. We add one small ledger."
- "Tab drives more Stripe volume: more prepaid top-ups, more metered billing, and a path for Billing merchants to serve agents before they are ready for stablecoins."
- "If Stripe ships a native hold on credit grants, Tab gets thinner, not dead."

For the investor judges: present it as an on-ramp and a wedge, not as a platform. Do not pitch a large market for the ledger itself.

---

## (g) Strongest adjacent reframing with the same two-hour build

**"Tab: MPP-style sessions for fiat. Prepay in your currency, spend in sub-cent dollars."**

Same code: open a tab (reservation against the credit balance), meter sub-cent usage, pause at the limit, top up through Checkout, close and settle to a Stripe meter, release the remainder. What changes is the story:

- **Lead with the cross-border buyer.** A customer in India buys a US-priced AI service that costs fractions of a cent per call. Per-call card payments are impossible and a wallet with stablecoins is not an option for them. One local-currency top-up funds a tab; sub-cent usage is aggregated; unused value comes back.
- **This touches all three tracks**: usage-based (meters and credits), cross-border (local-currency top-up, USD-priced usage), micro-transactions (sub-cent units aggregated under one payment).
- **Demo moment**: agent runs, the meter ticks in sub-cents, the tab hits its limit and the task pauses, the buyer tops up in rupees in Checkout, the task resumes, the tab closes with a receipt showing authorized, used, released, and the Stripe dashboard shows the meter events and the credit ledger.
- **Possible extra cross-border argument, UNVERIFIED**: customer-initiated top-ups avoid the failure modes of recurring or auto-recharge charges on some international cards. Check the facts before using it. Also check which local payment methods your test account can really show in Checkout.

Fallback reframing if you prefer a developer-tool story: **"the open-source reservation layer Stripe's own guide tells you to build."** Honest, easy to defend, lower ceiling.

---

## Recommended changes before 2:00 PM

1. Stop presenting the primitive as new. Name MPP sessions, Schematic and Autumn yourself in the first minute; it buys credibility with the Stripe judge.
2. Make cross-border the opening, not an afterthought (section g).
3. Change the wording: "reservation on prepaid credits", "drawn down", "returned to balance". Drop "hold on Stripe credits", "charged only for usage", "escrow".
4. Show Stripe depth explicitly: meter events, credit grants, credit balance summary, an alert webhook as a backstop, Checkout for the top-up.
5. Keep the one-liner, but be ready for the Stripe judge to mention Issuing for agents and Shared Payment Tokens. Answer: those are for purchases at merchants; a tab is for metered work at one vendor.
6. Have the "why wouldn't Stripe build it" answer ready and short (section d, item 4).

## What I could not check

- Any Stripe docs page in full (all [S]). Highest priority to re-read: the MPP sessions page, the alerts page, the billing credits page.
- Whether MPP sessions support cards or fiat funding, and their release status.
- Whether Stripe or Metronome have announced a native credit hold. I found none; absence in a quick search is not proof.
- Paid, Payman, Crossmint, Visa and Mastercard details.
- Stigg, Orb, Lago, OpenMeter and Flexprice for reservation features: none found in search extracts; their docs were not read in full.
- India-specific card pricing and payment-method availability.
