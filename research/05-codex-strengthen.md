# Tab | A spending limit for one AI job

**At 11:45** start the [sandbox test](#5-mapping-to-stripe) and the [two-worker race](#4-the-primitive) in parallel. Use [the script](#6-the-three-minute-demo) to decide what earns screen time. [Build schedule and fallbacks](#7-the-110-minute-build).

## 1. Verdict

**Tab is a feature.** A prepaid counter with a nicer top-up screen gives a buyer little reason to pay a second vendor. Show why a $5 balance cannot authorize a $4 job when the buyer set a $3 limit, then let the buyer resume the blocked worker without another payment.

## 2. Red team

These hypothetical questions are for rehearsal.

**1 · Stripe PM — “Why can’t I use Billing alerts and credit grants?”** Use both where they fit. Stripe [processes meter events asynchronously](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api) and [applies grants at invoice finalization](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits). The question at dispatch is whether worker B may *start*, given what A has already reserved. Show B getting a decision before either usage event appears. Never claim Stripe lacks spending controls across its whole product line.

**2 · Stripe PM — “Stripe and Tempo already have MPP sessions.”** Correct, even down to the best part of the pitch. [Tempo’s streaming example](https://tempo.com/developers/docs/guide/machine-payments/streamed-payments) checks before each unit, requests more authorization, resumes and distinguishes that from adding funds. [Sessions](https://mpp.dev/payment-methods/tempo/session) can return unused deposits and [integrate with Stripe](https://mpp.dev/payment-methods/stripe). Drop any protocol novelty claim. Tab helps a SaaS vendor coordinate competing workers, buyer consent and retry-safe outputs against an existing card-funded Billing account. Our 402 is an application response, with no claim of MPP compatibility.

**3 · Engineer — “Your hold is a database counter.”** Yes. The value is the enforced boundary. Run concurrent requests, inspect actual worker starts, retry the winner with the same key, and release only the unspent amount. If workers can bypass the gate or another app can consume the same grant, the guarantee fails. Isolate the demo customer and price.

**4 · Engineer — “What if the model runs long, crashes or replies twice?”** No good answer for an unbounded call. Sell a fixed-price batch or enforce a provider-side maximum, reserve before dispatch, then commit actual use once. An unknown outcome keeps its allocation pending reconciliation. Promise a cap on the customer’s service price, never on arbitrary upstream costs or exactly-once execution across crashes.

**5 · Investor — “Why wouldn’t Stripe build this?”** No good answer for the generic API. [Stripe Projects already offers per-provider spending caps](https://stripe.com/blog/stripe-projects-adds-new-agents-providers-developer-controls). Stripe can own reservations. Test whether a localization vendor will pay for connectors that know where to stop a render, which customer can approve it, and which output already exists on retry. If the customer only wants a balance endpoint, walk away.

**6 · Investor — “Who hurts enough to buy instead of writing 30 lines of SQL?”** Target the engineering lead who owns parallel paid work and handles disputes over duplicate jobs. Ask for the last incident, failed job logs, support time and write-off. Willingness to pay is **UNVERIFIED**. A pilot must beat an atomic counter plus a queue on recovery and billing accuracy, or this stays a library.

**7 · Stripe PM — “A US dollar sign on an Indian app is your international strategy?”** Show the buyer country and currency on an actual sandbox payment, the merchant account country, the consent amount and the matching Billing price. The US buyer can raise a job limit using remaining USD service credits without a second international payment. Show the payment count. Never imply live FX, local methods or settlement without evidence.

**8 · Engineer — “Did you charge me twice? What does ‘release’ mean?”** The pack is paid once up front. Its paid grant offsets eligible metered subscription usage when invoiced. Closing frees unused internal permission immediately. It creates neither a refund nor a second card charge. Show the purchase receipt, usage subtotal and remaining entitlement separately. If grant application cannot be shown, say so and label any projection.

## 3. The strongest version for this room

**Enter Usage-Based. Keep Tab. Rename the pitch “Tab — a spending limit for one AI job.”** Open on an Indian localization service selling to a US video studio. The studio has bought $5 of subtitle processing but authorized only $3 for this release. Those are two different decisions. Spanish and French subtitle workers each request a $2 batch at once. Which one gets to start?

**What earns originality.** The permission gap makes the story clear. The proof is a race, a durable checkpoint and a replay that produces no extra output or billed usage. A single progress bar that pauses at $3 will look like an MPP session. Usage-Based is the strongest fit because the card pays for a pack while Stripe Billing prices the underlying units.

### The international purchase is part of the product

- **Buyer view** shows US billing country, an explicit USD quote, the cap in the same currency and the exact amount required to continue. **Merchant view** shows the actual sandbox account country, a descriptive service line, customer, currency, payment ID and meter status. Use the real country. If the merchant is outside India, choose a supported foreign test buyer and adapt the story.
- **Let the US producer approve from their own screen.** Keep the Bengaluru operator’s job view open and show buyer approval in a second pane. Both read the same server state. The operator cannot authorize a higher cap. The buyer has $2 outside the $3 cap. Offer “Raise limit to $4” and “Allow up to $4.50 including a $0.50 buffer.” Both say “No new payment.” If funds really run out, show the same-currency purchase needed separately.
- **Keep the buyer’s quote intact across borders.** Bind the approval to customer, job, Stripe Price ID, currency and cap version. A retry from India cannot replace the US buyer’s USD quote with an INR price. Reject a currency mismatch before dispatch, keep the checkpoint and show the reason in the trace. If time permits, test this with a second real Price. An export in test mode proves neither live approval nor payout.

### Where to spend polish

| Judging lens | What the judges can inspect |
|---|---|
| Depth of Stripe usage | Expand one job receipt into the real Checkout payment, paid credit grant, metered subscription price, accepted meter events and an updated Stripe preview when available. |
| Working demo | A synchronized race, a visible blocked worker, a human decision and the saved checkpoint continuing. |
| Originality | Separate money the buyer paid from permission they gave this job. Show concurrency and duplicate delivery concretely. |
| Real-world use | A finished subtitle file survives a retry. Buyers can explain the bill by batch. |
| Cross-border | One overseas test purchase, buyer-only approval against the original currency and zero additional card payments for the extension. |

**Cut** Metronome, a general wallet, real card holds, AI shopping, animated token counters, FX math, country selectors, a second integration and alerts in the critical path. Replace “cards start at 50 cents and cost 30 cents” with “We sell half-cent units in a single paid pack.” The former depends on currency and contract. The latter is our demo price. Keep “Don’t give your agent a credit card. Open it a tab.” as a closing line only if the worker actually represents an agent.

## 4. The primitive

### Minimal data

One server process, one SQLite file, one isolated customer per run. For this USD price use integer **half-cent units** throughout Tab. A cue costs 1 unit. The $5 pack credits 1,000 units. Convert to Stripe money in cents only where required. Never round each cue or send fractional pennies to a card.

| Record | Fields that matter |
|---|---|
| Account | merchant, Stripe customer, currency, price, subscription, total funded units. Lock by customer and currency. |
| Funding | unique paid invoice ID, Checkout Session ID, verified amount, grant ID, provision state. |
| Tab | ID, account, job ID, cap, spent, state, expiry, version. Retain terminal spend. |
| Step | unique (tab, batch), input hash, maximum, actual, state, checkpoint/output reference, immutable event UUID. |
| Operations | unique (account, action, idempotency key), request hash, result. Save approver and cap change. Completed steps with unsent event status double as the outbox. |

### Money and permission

```text
credits         = verified funding − committed spend on ALL tabs
open holds      = sum(cap − spent) on open and paused tabs
available       = credits − open holds
room in tab     = this cap − this spent − this tab’s in-flight maxima
```

In-flight maxima are **inside** the hold. Counting them again against the account would understate available credit. A successful step moves actual units from held to consumed, so account availability stays constant. Closing releases only what remained held. A finalized invoice merely reconciles the spend already recorded. Never debit it again.

| Point in run, in USD | Credits left | Held | Free for other jobs | Room in tab |
|---|---:|---:|---:|---:|
| Fund 5 | 5.00 | 0 | 5.00 | — |
| Open 3 | 5.00 | 3.00 | 2.00 | 3.00 |
| A reserves 2, B asks for 2 | 5.00 | 3.00 | 2.00 | 1.00 |
| A finishes, B paused | 3.00 | 1.00 | 2.00 | 1.00 |
| Approve cap 4.50 | 3.00 | 2.50 | 0.50 | 2.50 |
| B finishes | 1.00 | 0.50 | 0.50 | 0.50 |
| Close | 1.00 | 0 | 1.00 | — |

### Contract

Use `POST /tabs`, then `POST /tabs/:id/{action}`. Read with `GET /tabs/:id`. Require an idempotency key on every mutation. Bind a buyer session to one account. Workers can request work but cannot extend their own cap. Pin the quote and compute prices server-side.

| Action | Atomic result |
|---|---|
| Open | Check currency, active funding, future expiry and `0 < cap <= available`. Insert OPEN. A second concurrent tab cannot reuse those units. |
| `meter` | For an OPEN tab, claim a bounded step before calling the worker. When it fits, write RUNNING and its maximum, commit, then dispatch. On success atomically mark DONE, save output, increment spent and queue its one Stripe event. Allow completion even if a sibling paused the tab. |
| Pause | If the request will not fit, save WAITING at the batch boundary, transition to PAUSED and return HTTP 402. No provider call or Stripe event. An existing running step may finish. |
| `extend` | Buyer approves an absolute new cap and expected version. Require a positive delta within account availability and enough new room for the waiting step. Record consent, increase hold by delta, reopen and retry only the waiting batch with a fresh attempt key and the same batch ID. A top-up increases funding only. |
| `close` | Reject while work is running. Stop pending work and mark CLOSED. Release unused hold. Keep all completed accounting. |
| `void` | Only before any work is committed or running. Mark VOID and release the whole hold. Once usage exists, close instead. |
| `expire` | Check server time on every mutation and sweep before availability reads. At expiry block dispatch and extension. If nothing is running, mark EXPIRED and release residual. Otherwise keep the hold until resolution, then expire. Terminal tabs cannot reopen. |

Example after the race, in half-cent units. The approval screen uses the server’s current state again before committing.

```json
{"status":402,"reason":"cap_exceeded","batch":"fr","needed":400,"room":200,
 "min_cap_increase":200,"available_outside_tab":400,"payment_needed":0}
```

**Race test.** Fire the two requests together. Have the winning worker wait briefly outside the transaction before completing. The losing request must return 402 while the winner is still RUNNING. Otherwise the demo might only prove a check after spend. Separately try opening two $3 tabs on $5. Only one may succeed.

**Concurrency.** Authorize the caller first, then check for an existing operation or completed step before checking tab state. A replay still returns its original result after close. Use a short `BEGIN IMMEDIATE` transaction for each read-check-write, including opening and extending. Run the worker and Stripe I/O outside it. On retries return the saved result, 202 for a running step, or 409 for changed inputs under the same key. A fresh key cannot rerun a DONE batch. Use `402 funding_required` when the approved increase exceeds free funding. A failed request can be retried with a fresh key after funding.

**Failure rule.** Known zero-work failure frees the step reservation. Unknown completion stays locked for reconciliation. A worker with no enforceable maximum is ineligible. Never release an ambiguous step on a timer. For the sprint use deterministic fixed batches and one process. Skip general crash recovery, distributed locks and continuous streaming.

## 5. Mapping to Stripe

**Put the card payment on a Stripe Billing invoice.** First try a [mixed Checkout cart](https://docs.stripe.com/payments/checkout/how-checkout-works) in subscription mode. One paid initial invoice buys the service pack. The metered subscription continues afterward. Disclose the subscription on the purchase screen. Test this combination immediately on the assigned account.

| Step | Stripe sandbox | Tab owns |
|---|---|---|
| Configure once | [Billing Meter](https://docs.stripe.com/billing/subscriptions/usage-based/implementation-guide) with event name `subtitle_cues`, aggregation `sum`, customer key `stripe_customer_id`, value key `value`. Create descriptive Products and two [Prices](https://docs.stripe.com/api/prices/create) in USD. One-time `unit_amount=500` and recurring monthly `usage_type=metered`, `recurring.meter=<meter ID>`, `unit_amount_decimal="0.5"` in **cents**. | Read and pin these IDs, currency and price. Never let a browser supply costs. |
| Sell | Create a named Customer with full US test billing address. [Checkout Session](https://docs.stripe.com/api/checkout/sessions/create), `mode=subscription`, existing customer, card, pack quantity 1 and metered price **without quantity**. The one-time item appears on the initial invoice only. | Bind Session to account and order. Show USD service description on invoice. Use the real subscription ID for later previews. |
| Confirm payment | [Fulfillment](https://docs.stripe.com/checkout/fulfillment?ui=full-page) via signed `checkout.session.completed`, [invoice.paid](https://docs.stripe.com/billing/subscriptions/webhooks) and server retrieval on return. Verify customer, expected initial invoice, paid status, USD 500 cents, correct pack and active subscription. | One fulfillment function keyed by initial invoice ID. A redirect, a zero-dollar renewal or a duplicate webhook cannot create credits. |
| Fund | [Create Credit Grant](https://docs.stripe.com/api/billing/credit-grant/create) with customer, `category=paid`, `amount.type=monetary`, `amount.monetary={currency:"usd",value:500}`, `applicability_config.scope.price_type=metered`. Use Stripe idempotency key derived from paid invoice. | One eligible price on a fresh customer. Unlock 1,000 units only after confirming an effective grant with sufficient balance. Persist pending provision and retry safely. The grant is a separate API call. |
| Open, reserve, pause, approve, retry | No [standard grant operation](https://docs.stripe.com/api/billing/credit-grant) identified for a per-job hold. [Usage alerts](https://docs.stripe.com/billing/subscriptions/usage-based/monitor) can notify later. | All atomic admission checks, consent, expiry and progress. No PaymentIntent capture or grant mutation here. |
| Record done work | [Create Meter Event](https://docs.stripe.com/api/billing/meter-event/create) per completed batch. Use `event_name=subtitle_cues`, `payload={stripe_customer_id:"<customer>",value:"400"}` and a stable step UUID as `identifier`. | Send serially per customer and meter. Reuse the same identifier, timestamp and Stripe idempotency key on retry. Persist Stripe’s returned identifier and delivery status. Never send a blocked step. |
| Close, void, expire | No card action. The grant survives. [Preview the subscription invoice](https://docs.stripe.com/api/invoices/create_preview) with `POST /v1/invoices/create_preview` and `subscription`. Check meter summaries if delayed. | Release residual. Distinguish local committed, Stripe accepted, aggregated and invoiced. Retry delivery, never rerun a worker to fix billing. |
| Reconcile | [Billing credits](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits) apply at eligible invoice finalization. Compare the invoice and [credit balance summary](https://docs.stripe.com/api/billing/credit-balance-summary/retrieve) to local records. Pass customer, `filter[type]=credit_grant` and `filter[credit_grant]=<grant ID>`. | Expected later usage invoice in this isolated example is $4 gross, $4 credit, $0 due before any taxes, leaving $1. Freeze new work on mismatches. Show projected balances as local until confirmed. |

**Read the receipt aloud.** “We collected $5 once. The two batches total $4. Tab has $1 available for another job.” Show Stripe’s actual grant ledger balance alongside this local calculation. If they differ before finalization, point to the outstanding usage, never hardcode the Stripe amount.

**If the buyer needs more funds.** Reuse the existing customer and subscription. For a second pack use a separate [one-time Checkout Session with invoice creation](https://docs.stripe.com/api/checkout/sessions/create) enabled, the same pack Price and a service description. Verify the paid pack invoice and issue one new grant. Do not repeat the mixed cart, which would start another subscription. Leave this purchase path out of the three-minute demo.

**Boundaries.** Stripe owns prices, billed usage, credits, invoices and payment. Tab’s local records govern admission between asynchronous updates. A competing invoice could consume the grant first. Restrict the demo to one service, no other usage writers, no discounts, no taxes and one period. Don’t use the Stripe balance alone to reopen funds after an event. Only describe access to account-specific features after a successful test.

## 6. The three-minute demo

**The aha is the second worker staying at zero starts.** It has a valid customer and enough paid credit. It lacks permission for this job. One click raises the limit, that exact worker finishes, and the count of successful card payments stays at one.

Use two independent batches of the same subtitle job, such as English-to-Spanish and English-to-French, so both can run concurrently. Each contains 400 cues priced at $0.005. These are demo inputs. Use real worker counters and real Stripe responses. A new run uses a fresh test customer. Start with Checkout ready in a second browser tab. Use separate counters for the comparison and the paid run.

| Time | Say and do | Visible proof |
|---|---|---|
| 0:00–0:18 | “A US studio wants five dollars of processing from our Bengaluru service but only authorizes three for this release. Which number should the worker obey?” Show the quote. | Merchant country, US billing country, $5 pack, $3 job limit. Adapt countries to the real account. |
| 0:18–0:42 | Pay once with a US test card in Stripe Checkout and open the $3 tab. “This prepays the service. It doesn’t give every job permission to use the whole pack.” | Paid initial USD invoice, grant and metered subscription IDs from the server. If bank authentication slows the run, switch to a funded sandbox customer and say so. |
| 0:42–1:02 | Run **Report only** in a clearly labeled local comparison. Synchronize two reads of $3 before either worker reports its $2 result. “Both started. We learned we exceeded the limit after the work was done.” | Two starts, $4 cost, $1 over the job limit. No Stripe usage from this comparison. Label it naive dispatch. |
| 1:02–1:28 | Click **Run with Tab** once. “Same two requests. Watch the start count.” Let the server choose the winner. | First reserves $2. Other gets 402 before execution. After the winner commits, show 400 cues, $1 left on job, $2 unallocated and the blocked batch ID. |
| 1:28–1:52 | Ask the room “Do we need another card payment?” Reveal **$1 more permission needed · $0 purchase**. Switch to the buyer pane. “I’ll allow a fifty-cent buffer.” Select $4.50. | Record USD, original price and both caps. Only the paused batch resumes. No redirect. No repeated output. |
| 1:52–2:12 | Replay the completed request, then close. “Retries should be boring.” | Two total starts, two unique outputs, 800 cues, $4 consumed, $0.50 released, $1 reusable. One paid pack. |
| 2:12–2:44 | Open **Trace in Stripe**. Show the payment, paid grant, accepted event identifiers and metered price. “Stripe prices the usage. Tab decides if work can begin.” | Stripe preview if current. Otherwise show “aggregation pending” and a labeled rehearsal preview from the same build. Never narrate an accepted event as an invoiced one. |
| 2:44–3:00 | “One international payment. Two finished files. The US buyer controlled what our Bengaluru workers could spend, right down to the last batch. That’s Tab.” | End on both outputs and the one-payment receipt. |

**Form opener, once verified.** “Two subtitle workers each ask for $2. Their US customer prepaid $5 but approved only $3. Tab blocks the second worker before it spends, then resumes it on buyer approval. One Stripe Billing payment, two metered batches, no duplicate work.”

**Shortlist first.** The form is the first demo. Lead with a screenshot of the 402 beside the **$2 still unallocated** and the **$1 approval gap**. If the form accepts video, capture the race, approval, retry and Stripe proof in one short take today. Keep a second browser tab on the already verified receipt.

## 7. The 110-minute build

**11:45–13:35 IST.** Use the stack both can debug fastest. Default to one Python process with Flask, SQLite, Stripe’s SDK, plain HTML and small JavaScript fetch calls. Serve one page locally. Use two real concurrent HTTP requests, separate SQLite connections and no external queue. A owns Stripe end to end. B owns the gate and the screen. Agree on one account ID and the receipt JSON before splitting.

| Time IST | A · Stripe and evidence | B · permission and demo | Gate |
|---|---|---|---|
| 11:45–12:00 | Confirm sandbox country and test mode. Create meter, prices, US Customer and mixed Session. Try the card immediately. Probe grants on a disposable test customer. | Scaffold one page, DB, funding interface, open and balance transaction. Prepare two 400-cue fixtures. | Choose currency and grant path by noon. |
| 12:00–12:15 | Verify paid initial invoice, map subscription and create grant idempotently. Return funding record. | Build reserve, finish, 402 and race test. Count starts inside the worker. | One paid pack. Exactly one of two $2 requests fits $3. |
| 12:15–12:30 | Wire completed steps to serialized event delivery. Start a rehearsal run early to let usage aggregate. | Implement approval with version check, retry, close and release. Show both batch outputs. | First end-to-end real run. |
| 12:30–12:45 | Add receipt IDs, Dashboard links, preview and pending state. Check for delivery errors. | Build report-only comparison, blocked step, approval and retry controls. | Freeze scope. Confirm 800 cues and $1 local balance. |
| 12:45–13:00 | Replay fulfillment and event delivery. Verify no duplicate funding. Check Stripe proof against DB. | Test simultaneous opens, changed-key retry, cap rejection, void, expiry and currency mismatch. | Fix accounting defects first. |
| 13:00–13:15 | Save sandbox proof for a completed run and set up another funded customer. | Rehearse once at speed. Simplify to one screen and remove dead buttons. | A demonstrable build even with slow aggregation. |
| 13:15–13:30 | Capture the short submission demo and real object IDs without keys or personal details. | Write the form answer and time a second full run. | No new features. |
| 13:30–13:35 | Confirm test mode and working links. | Reset fresh run, retain completed run. | Handoff to form. |

**13:35–13:55** submit and check the form confirmation. Keep five minutes before 14:00. Preserve the working build for 14:45.

**If behind at 12:30** drop the comparison animation, custom receipt UI and second purchase path. Keep the server race, show the raw 402 and let Stripe Dashboard serve as the receipt. A covers the merchant and Stripe proof during the demo. B plays the buyer.

**Mock only the model.** Label the translations as fixtures. Have real workers process cue arrays and produce downloadable subtitle text. The comparison is deliberately local. The actual card flow, Billing subscription, meter events, reservation, approval, output count, duplicate handling and release must work. No fabricated Stripe IDs or “paid” states.

### Switches if the sandbox disagrees

1. **India export.** Start with a US Visa test card `4242 4242 4242 4242`, future expiry, valid test CVC and full US billing details. If USD fails, check export fields first. Then try an INR-priced service with the same US customer and foreign test card. Recreate the price and grant together, choose sensible rupee demo prices and recalculate the UI. Claim only foreign-card acceptance if successful. Domestic-only is a clearly labeled loss of cross-border proof.
2. **Mixed Checkout blocked.** [Create a subscription](https://docs.stripe.com/api/subscriptions/create) with the metered price, `collection_method=send_invoice`, `days_until_due=1` and the [first-invoice pack](https://docs.stripe.com/billing/invoices/subscription) via `add_invoice_items`. [Finalize if draft](https://docs.stripe.com/api/invoices/finalize), open [hosted_invoice_url](https://docs.stripe.com/invoicing/hosted-invoice-page) and pay with the test card. Verify the paid invoice before provisioning. Active subscription status alone is insufficient.
3. **Grants unavailable.** With a fresh customer, switch to a $5 monthly plan including 1,000 cues and a [graduated metered price](https://docs.stripe.com/subscriptions/pricing-models/tiered-pricing) with zero incremental cost through 1,000, then a positive rate. Gate at 1,000. Quote in cues, show 600 authorized, 900 after approval, 800 used, 200 left this period. No paid-grant or $4 invoice claim. Never collect a pack and also bill its covered usage in full.
4. **Webhook or preview slow.** Retrieve the Session and invoice server-side on return using the same fulfillment function. Disclose a local-only demo if webhooks are missing. Show accepted events plus a timestamped prior sandbox run while summaries lag.
5. **Meter or payment inaccessible.** Ask the Stripe mentor for a working sandbox at once, while B finishes the gate. If either demonstration fails, the entry risks disqualification. No alternate billing provider or simulated success.

## 8. The company

**Wedge — sell recovery for paid parallel work.** Start with localization APIs that fan one video into multiple language jobs for agencies abroad. The buyer is the vendor’s engineering lead. The end user is the producer who can authorize more of a client’s budget. The first integration wraps one queue’s dispatch function and attaches the approval history and output IDs to the usage receipt.

**Why now.** [Metronome’s zero-overage guide](https://docs.metronome.com/guides/pricing-packaging/apply-credits-and-commits/guarantee-zero-overages) explicitly leaves application gating to developers. A zero-price overage can protect the customer while the vendor still buys compute. [MPP sessions](https://mpp.dev/payment-methods/tempo/session) also make generic payment authorization easy to copy. The opportunity is deciding which job keeps running and recovering the interrupted one. Demand for a separate product is **UNVERIFIED**.

**Test before raising.** Ask a prospect to replay a real failed batch through Tab in shadow mode. Compare against their existing queue plus a transactional counter. Measure work started without approval, duplicated provider calls, completed jobs after a pause, support time and added dispatch latency. Distinguish seller cost avoided from customer revenue deferred. Seek a paid pilot priced per active workflow with a minimum, independent of card volume. If nobody will share an incident or pay to replace the in-house fix, publish the library and move on.

**Expansion and moat.** Next cover renders, transcription and document processing. Add project budgets, delegated approvals across time zones, provider cancellation and invoice reconciliation. Today there is no moat. A maintained set of tested adapters for provider-specific retries, partial results and cancellations could earn one. Each merchant continues selling its own services on its own Stripe account. Never pool customer funds across vendors.

**Three other lines**

1. “Your customer prepaid five dollars. This job only has permission to spend three.”
2. “Two workers, one budget. Tab stops the second before it costs you.”
3. “Sell AI work across borders. Let buyers approve the next step without paying again.”

## 9. Verified facts and assumptions

### Verified in primary sources

- **Payment economics vary.** Stripe lists a [USD minimum of $0.50 under the applicable settlement conditions](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts). The familiar 30-cent fixed component appears on [US domestic standard card pricing](https://stripe.com/pricing). [India’s schedule](https://stripe.com/in/pricing) differs. Neither number is a universal property of card payments.
- **Exports from India.** [Stripe’s India guide](https://docs.stripe.com/india-accept-international-payments) allows sandbox export charges without live export opt-in, describes INR and foreign-currency presentment for overseas customers, and requires buyer details and descriptive invoice lines for services. It describes INR payouts. [Stripe test cards](https://docs.stripe.com/testing#international-cards) identify 4242 as US Visa. [Adaptive Pricing](https://docs.stripe.com/payments/currencies/localize-prices/adaptive-pricing?payment-ui=stripe-hosted#limitations) has Indian merchant and base-currency conditions. Explicit USD pricing avoids dependence on that feature.
- **Billing payment and usage.** [Checkout](https://docs.stripe.com/api/checkout/sessions/create) supports an initial one-time item alongside recurring prices. [Metered subscription quantities](https://docs.stripe.com/billing/subscriptions/quantities) are usage-driven. [Decimal price amounts](https://docs.stripe.com/api/prices/create) use minor units. [Invoice rounding](https://docs.stripe.com/products-prices/manage-prices#rounding) occurs per line. Two 400-cue batches avoid residual fractions.
- **Credit limits.** [Paid grants](https://docs.stripe.com/api/billing/credit-grant/create) are documented. [Eligibility and restrictions](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits) include currency match, eligible metered subscription usage, time window and available balance at finalization. First-party services only. No third-party spending or general stored-value wallet. The [published grant API](https://docs.stripe.com/api/billing/credit-grant) lists no job reservation operation.
- **Timing and duplicates.** [Usage reporting](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api) is asynchronous. [Meter identifiers](https://docs.stripe.com/api/billing/meter-event/create) have a rolling uniqueness window of at least 24 hours. [Idempotency keys](https://docs.stripe.com/api/idempotent_requests) also have finite retention. Keep local records and reconcile old ambiguous sends before replay. [Alerts and thresholds](https://docs.stripe.com/billing/subscriptions/usage-based/monitor) evaluate reported usage and can overshoot. [Preview invoices](https://docs.stripe.com/api/invoices/create_preview) are provisional.
- **Overlap is material.** [Stripe and Tempo’s MPP announcement](https://stripe.com/blog/machine-payments-protocol), [session mechanics](https://mpp.dev/payment-methods/tempo/session) and [Stripe settlement integration](https://mpp.dev/payment-methods/stripe) rule out claiming a new payment protocol. [Stripe’s 2026 announcements](https://stripe.com/blog/everything-we-announced-at-sessions-2026) list sub-second Metronome charging for a Q4 private preview. That is a roadmap statement. Avoid claims that Stripe cannot do real-time billing.

### Assumptions and open checks

- **UNVERIFIED — event details.** Timings, rubric, rules and submission process come from the brief. [Stripe’s implementation guide](https://docs.stripe.com/billing/subscriptions/usage-based/implementation-guide) recommends Metronome for new integrations. Given the supplied rule, use Stripe Billing Meters directly unless the organizer explicitly clears a different path. Track choice is a recommendation. No weighting assumed.
- **UNVERIFIED — assigned account.** Merchant country, export permission in this sandbox, effective API version, allowed test cards, grant access, mixed metered Checkout success, fallback eligibility, webhook delivery and time to visible usage all need a real smoke test. No account was accessed for this memo.
- **UNVERIFIED — business.** The studio, workflows and dollar amounts form an illustrative test case. No customer, incident frequency, savings, margin or willingness to pay is asserted. The gate covers only bounded work handed to it. Production behavior across crashes, refunds, disputes, other writers, FX and tax remains unproven.
