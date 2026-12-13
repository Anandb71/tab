# Tab | A spending limit for one AI job

## 1. Verdict

**Feature.** A prepaid counter with a nicer top-up screen gives a buyer little reason to switch billing systems or pay a second vendor. Build the part a buyer can test in ten seconds — two workers compete for the last funded step of an overseas customer’s job, only one starts, and the other resumes exactly once after approval.

## 2. Red team

**1 · Stripe PM — “Why can’t I use Billing alerts and credit grants?”** Use both where they fit. Stripe [processes meter events asynchronously](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api) and [applies grants at invoice finalization](https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits). The question at dispatch is whether worker B may *start*, given what A has already reserved. Show B getting a decision before either usage event appears. Never claim Stripe lacks spending controls across its whole product line.

**2 · Stripe PM — “Stripe and Tempo already have MPP sessions.”** Correct. [Sessions](https://mpp.dev/payment-methods/tempo/session) already fund a channel, use cumulative signed vouchers, allow more funding and return unused value. [MPP also integrates with Stripe](https://mpp.dev/payment-methods/stripe). Drop the new-protocol claim. Sell a merchant’s execution policy across workers using one existing Billing customer’s credits. Our 402 is an application response, with no claim of MPP compatibility.

**3 · Engineer — “Your hold is a database counter.”** Yes. The value is the enforced boundary. Run concurrent requests, inspect actual worker starts, retry the winner with the same key, and release only the unspent amount. If workers can bypass the gate or another app can consume the same grant, the guarantee fails. Isolate the demo customer and price.

**4 · Engineer — “What if the model runs long, crashes or replies twice?”** No good answer for an unbounded call. Sell a fixed-price batch or enforce a provider-side maximum, reserve before dispatch, then commit actual use once. An unknown outcome keeps its allocation pending reconciliation. Promise a cap on the customer’s service price, never on arbitrary upstream costs or exactly-once execution across crashes.

**5 · Investor — “Why wouldn’t Stripe build this?”** No good answer for the generic API. Stripe can own reservations. Test whether a localization vendor will pay for connectors that know where to stop a render, which customer can approve it, and which output already exists on retry. If the customer only wants a balance endpoint, walk away.

**6 · Investor — “Who hurts enough to buy instead of writing 30 lines of SQL?”** Target the engineering lead who owns parallel paid work and handles disputes over duplicate jobs. Ask for the last incident, failed job logs, support time and write-off. No verified demand yet. A pilot must beat an atomic counter plus a queue on recovery and billing accuracy, or this stays a library.

**7 · Stripe PM — “A US dollar sign on an Indian app is your international strategy?”** Show the buyer country and currency on an actual sandbox payment, the merchant account country, the consent amount and the matching Billing price. The US buyer can raise a job limit using remaining USD service credits without a second international payment. Show the payment count. Never imply live FX, local methods or settlement without evidence.

**8 · Engineer — “Did you charge me twice? What does ‘release’ mean?”** The pack is paid once up front. Its paid grant offsets eligible metered subscription usage when invoiced. Closing frees unused internal permission immediately. It creates neither a refund nor a second card charge. Show the purchase receipt, usage subtotal and remaining entitlement separately. If grant application cannot be shown, say so and label any projection.

## 3. The strongest version for this room

**Enter Usage-Based. Keep Tab. Rename the pitch “Tab — a spending limit for one AI job.”** Open on an Indian localization service selling to a US video studio. The studio has bought $5 of subtitle processing but authorized only $3 for this release. Those are two different decisions. A translator and a reviewer each request a $2 batch at once. Which one gets to start?

### The international purchase is part of the product

- **Buyer view** shows US billing country, an explicit USD quote, the cap in the same currency and the exact amount required to continue. **Merchant view** shows the actual sandbox account country, a descriptive service line, customer, currency, payment ID and meter status. Use the real country. If the merchant is outside India, choose a supported foreign test buyer and adapt the story.
- **Make the second border crossing disappear.** The buyer has $2 outside the $3 cap. The next $2 batch needs only $1 more authority. Offer “Raise cap to $4.50” with “$1 minimum increase · $0 charged today for this change.” Never silently spend the rest of the pack. If funds are genuinely short, route back to a same-currency Checkout. Distinguish insufficient permission from insufficient funds in code and copy.
- A single customer, price, grant and ledger stay in one currency. Reject a mismatched grant or price before dispatch. A live currency-mismatch rejection is a better backup than flags or a pretend conversion. This demonstrates a real international sale **scenario in test mode**. It does not prove local payout, tax compliance or live export readiness.

### Where to spend polish

| Judging lens | What the judges can inspect |
|---|---|
| Depth of Stripe usage | Expand one job receipt into the real Checkout payment, paid credit grant, metered subscription price, accepted meter events and an updated Stripe preview when available. |
| Working demo | A synchronized race, a visible blocked worker, a human decision and the saved checkpoint continuing. |
| Originality | Separate money the buyer paid from permission they gave this job. Show concurrency and duplicate delivery concretely. |
| Real-world use | A finished subtitle file survives a retry. Buyers can explain the bill by batch. |
| Cross-border | One verified foreign buyer purchase, one currency from quote through usage, zero additional card payments for the extension. |

**Cut** Metronome, a general wallet, real card holds, AI shopping, streaming token theater, FX math, multi-country selectors, a second integration, and alerts in the critical path. Replace “cards start at 50 cents and cost 30 cents” with “We sell half-cent units in a single paid pack.” The former depends on currency and contract. The latter is our demo price. Keep “Don’t give your agent a credit card. Open it a tab.” as a closing line only if the worker actually represents an agent.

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
can start here  = this cap − this spent − this tab’s in-flight maxima
```

In-flight maxima are **inside** the hold. Counting them again against the account would understate available credit. A successful step moves actual units from held to consumed, so account availability stays constant. Closing releases only what remained held. A finalized invoice merely reconciles the spend already recorded. Never debit it again.

| Point in run, in USD | Credits left | Held | Free for other jobs | Can start here |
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
| `extend` | Buyer approves an absolute new cap and expected version. Require positive delta within account availability. Record consent, increase hold by delta, reopen and retry only the waiting batch with a fresh attempt key and the same batch ID. A top-up increases funding only. |
| `close` | Reject while work is running. Stop pending work and mark CLOSED. Release unused hold. Keep all completed accounting. |
| `void` | Only before any work is committed or running. Mark VOID and release the whole hold. Once usage exists, close instead. |
| `expire` | Check server time on every mutation and sweep before availability reads. At expiry block dispatch and extension. If nothing is running, mark EXPIRED and release residual. Otherwise keep the hold until resolution, then expire. Terminal tabs cannot reopen. |

Example after the race, in half-cent units. The approval screen uses the server’s current state again before committing.

```json
{"status":402,"reason":"cap_exceeded","batch":"fr","needed":400,"room":200,
 "min_cap_increase":200,"available_outside_tab":400,"payment_needed":0}
```

**Concurrency.** Use a short `BEGIN IMMEDIATE` transaction for each read-check-write, including opening and extending. Run the worker and Stripe I/O outside it. On retries return the saved result, 202 for a running step, or 409 for changed inputs under the same key. A fresh key cannot rerun a DONE batch. Use `402 funding_required` when the approved increase exceeds free funding. A failed request can be retried with a fresh key after funding.

**Failure rule.** Known zero-work failure frees the step reservation. Unknown completion stays locked for reconciliation. A worker with no enforceable maximum is ineligible. Never release an ambiguous step on a timer. For the sprint use deterministic fixed batches and one process. Skip general crash recovery, distributed locks and continuous streaming.

## 5. Mapping to Stripe

## 6. The three-minute demo

**The aha is the second worker staying at zero starts.** It has a valid customer and enough paid credit. It lacks permission for this job. One click raises the limit, that exact worker finishes, and the count of successful card payments stays at one.

Use two independent batches of the same subtitle job, such as English-to-Spanish and English-to-French, so both can run concurrently. Each contains 400 cues priced at $0.005. These are demo inputs. Use real worker counters and real Stripe responses. A new run uses a fresh test customer. Start with Checkout prefilled or ready in a second tab.

| Time | Say and do | Visible proof |
|---|---|---|
| 0:00–0:18 | “A US studio bought five dollars of processing from our Bengaluru service. It authorized three for this job. Which number should the worker obey?” Show the quote. | Merchant country, US billing country, $5 pack, $3 job limit. Adapt countries to the real account. |
| 0:18–0:42 | Pay once with a US test card in Stripe Checkout. “This prepays the service. It doesn’t give every job permission to use the whole pack.” | Paid USD Session, grant and metered subscription IDs from the server. If bank authentication slows the run, switch to a funded sandbox customer and say so. |
| 0:42–1:02 | Run **Report only** in a clearly labeled local comparison. Synchronize two reads of $3 before either worker reports its $2 result. “Both started. We learned we exceeded the limit after the work was done.” | Two starts, $4 cost, $1 over the job limit. No Stripe usage from this comparison. This is an example of naive dispatch, not a Stripe bug. |
| 1:02–1:28 | Click **Run with Tab** once. “Same two requests. Watch the start count.” Let the server choose the winner. | First reserves $2. Other gets 402 before execution. After the winner commits, show 400 cues, $1 left on job, $2 unallocated and the blocked batch ID. |
| 1:28–1:52 | Ask the room “Do we need another card payment?” Reveal **$1 more permission needed · $0 purchase**. Approve the preset $4.50 cap as the buyer. | Approval records old and new caps. Only the paused batch resumes. No redirect. No repeated output. |
| 1:52–2:12 | Replay the completed request, then close. “Retries should be boring.” | Two total starts, two unique outputs, 800 cues, $4 consumed, $0.50 released, $1 reusable. One paid pack. |
| 2:12–2:44 | Open **Trace in Stripe**. Show the payment, paid grant, accepted event identifiers and metered price. “Stripe prices the usage. Tab decides if work can begin.” | Stripe preview if current. Otherwise show “aggregation pending” and a labeled rehearsal preview from the same build. Never narrate an accepted event as an invoiced one. |
| 2:44–3:00 | “The studio approved a job, once in its own currency. The second worker waited for permission, finished the file and never asked for another card payment. That’s Tab.” | End on both outputs and the one-payment receipt. |

**Shortlist first.** The form is the first demo. Lead with a screenshot of the 402 beside the **$2 still unallocated** and the **$1 approval gap**. If the form accepts video, capture the race, approval, retry and Stripe proof in one short take today. Keep a second browser tab on the already verified receipt.

## 7. The 110-minute build

## 8. The company

## 9. Verified facts and assumptions
