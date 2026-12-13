# Tab

**Don't give your agent a credit card. Open it a tab.**

Tab lets an AI company sell work by the fraction of a cent to customers abroad, with a spending limit the customer sets and a decision made *before* the work starts. It runs on Stripe Billing, with no second billing system.

Live site: **https://solistair.cv**, where the product is shown under the name **Solistair** (also at https://web.3-6-128-144.sslip.io, a spare address for the same site that does not depend on the domain) · API: **https://api.solistair.cv** · both on one AWS server in Mumbai · Built at Make it Count · Bengaluru (Stripe × The Product Folks), 13 December 2026.

## The problem: payment is not permission

AI work is priced in fractions of a cent. A card charge cannot go that low, so sellers sell prepaid credits. But usage billing only records spend after it has happened. Stripe Billing applies credits when the invoice is finalized, and its meters add usage up with a delay (we measured 30 to 70 seconds in the sandbox). Nothing in that chain can say no.

So three things go wrong, and they get worse when the customer is an agent running jobs in parallel:

- **Overruns.** Two workers check the same balance, both see enough, both start.
- **Surprise bills.** The customer prepaid five dollars and meant this job to spend three.
- **No trust across borders.** A brand in Austin is asked to give an open meter to a vendor in Bengaluru it has never met.

Paying five dollars is not the same as allowing five dollars on this job. Cards solved this long ago with authorize and capture. Usage billing has no such step. Tab is that step.

## How it works

Tab uses the words of a bar tab, in the API and everywhere else.

| | |
|---|---|
| **Pack** | The buyer prepays once, in their own currency, through Stripe Checkout. It becomes Stripe billing credits. |
| **Tab** | A spending limit for one job, set by the buyer. That much of the balance is held. |
| **Round** | A batch of work. Its full cost is reserved against the limit before it starts. |
| **Cut off** | A round that does not fit is refused before it starts (HTTP 402). Nothing is spent. |
| **Another round** | The buyer approves a higher limit. No new card payment: it only releases money already prepaid. Exactly the refused round resumes. |
| **Close out** | Usage settles on a Stripe invoice paid from the credits. The unused part of the limit is released. |

The demo seller is **Lipi**, a Bengaluru studio that localizes product listings with AI at **half a US cent per listing**. Its buyers are a skincare brand in Austin (USD), an outfitter in London (GBP) and a homeware shop in Singapore (SGD).

The moment that matters: the buyer's agent orders Spanish and French at the same instant against a $3.00 limit. Each costs $2.00.

- **Without Tab**, both workers see $3.00 of room, both start, and the job spends $4.00.
- **With Tab**, one starts. The other is cut off before it spends anything. The buyer approves $1.00 more, that round resumes, and the card was charged once, at the start.

## What is real today

Everything below runs against a real Stripe sandbox, on the live URL.

- Prepaid packs through Stripe Checkout in USD, GBP and SGD, funded by a verified webhook.
- A ledger of holds with compare-and-set writes, so two requests can never both win the same room.
- Rounds that reserve before they start, with retries that never charge twice.
- Buyer approval with a version check, so a stale screen cannot approve twice.
- Settlement to a Stripe invoice with credits applied and zero due.
- A side-by-side "without Tab" run of the same orders.
- Balances that rebuild from Stripe if Tab's own store is lost. Stripe stays the record of money.
- 19 automated tests, including 18,000 randomized ledger operations that check the invariants after every step, and a scripted end-to-end run (`scripts/e2e.ts`).

Mocked or simplified, and labelled as such: the demo buyers are fictional; without an OpenAI key the localization falls back to a built-in simulated workload (`simulated: true` on the round).

## On Stripe

| Stripe product | What it does in Tab |
|---|---|
| **Checkout** | Sells the pack in the buyer's currency, with the name, address and description an Indian exporter needs on the charge. |
| **Webhooks** | `checkout.session.completed` funds the buyer. Invoice and subscription events appear in the buyer's feed. |
| **Billing credit grants** | Hold the prepaid balance. They apply to metered prices only. |
| **Billing meters and metered prices** | Half a cent per listing (`unit_amount_decimal`), in three currencies. One meter event per finished round, with an identifier so a retry counts once. |
| **Subscriptions** | One per tab, so every job gets its own bill. |
| **Invoices** | Closing a tab bills its usage now. Credits are applied and the hosted invoice is the buyer's receipt. |

Two things we learned the hard way and handle: Stripe adds usage up in whole UTC minutes per customer, so two tabs of one buyer touching the same minute would each be billed for all of it (Tab starts the next tab's subscription after that minute); and finalizing an invoice before the meter has caught up bills zero (Tab waits until the invoice preview shows every unit). Details in [research/06-sandbox-smoke.md](research/06-sandbox-smoke.md).

## Who pays, and how much

- **The buyer abroad** pays the seller for work: a brand with 2,000 listings in five languages pays about $50 per catalog refresh. An agency refreshing 50 such brands monthly pays about $30,000 a year.
- **The seller** would pay Tab a small share of the usage it authorizes. The first sellers are Indian AI and API companies exporting to the US, UK and Singapore, who need buyers abroad to trust a meter they cannot see.

Why this is more than a feature: every product sold by usage needs this ledger, and today each one builds it in-house. Agents make it urgent, because nobody is watching when the spend happens. The seller API is the way in. The larger product is the buyer's side: one tab, one limit and one approval across every seller their agents use.

## Run it

```
npm install
npm run dev                                         # API on http://localhost:8787
npm test                                            # ledger and worker tests
npx tsx scripts/e2e.ts https://api.solistair.cv   # the whole flow against the live API
```

`.env` needs a Stripe sandbox key (`STRIPE_SECRET_KEY`). Optional: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (state survives restarts), `OPENAI_API_KEY` (a live model does the work), `STRIPE_WEBHOOK_SECRET` (written by `scripts/webhook.ts`).

## Where things are

| | |
|---|---|
| [docs/FRONTEND.md](docs/FRONTEND.md) | The API contract for the frontend |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Form answers, demo script, judge questions |
| `src/ledger.ts` | The rules: holds, rounds, approvals. Pure functions, no I/O |
| `src/service.ts` | Transactions, the worker, settlement |
| `src/stripe.ts` | Every Stripe call |
| `src/app.ts` | HTTP routes |
| `research/` | What we learned about the event, Stripe, the market and the alternatives |
