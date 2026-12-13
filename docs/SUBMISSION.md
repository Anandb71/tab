# Submission pack

Form: https://forms.gle/rwEJDsxkFMenJHqg6 · **closes 2:00 PM IST**. One submission per team. Paste the answers below; change the wording freely, but keep every claim true to what the product does.

## Fields

**Project name:** Solistair. This is the name on the site and the domain; a "tab" is what a buyer opens in it. If you would rather submit as "Tab", change the name here and in the two answers below. Nothing else depends on it.

**Track:** tick all three (Usage-Based, Cross-Border, Micro-Transactions). Solistair meters usage, sells to buyers abroad in their currency, and prices one action at half a cent.

**Project link:** https://solistair.cv (if the domain is not resolving when you fill the form, use https://web.3-6-128-144.sslip.io: the same site on the same AWS server). The API alone is https://api.solistair.cv.

### Describe your project

> Solistair lets an Indian AI company sell work by the fraction of a cent to customers abroad, without either side getting a surprise.
>
> AI work is priced in fractions of a cent, so sellers sell prepaid credits. But usage billing only records spend after it happens: credits are applied when the invoice is cut, and meters report with a delay. Nothing can say no in time. Agents overrun budgets, parallel jobs race each other, and a brand in Austin has to trust a vendor in Bengaluru with an open meter. Paying five dollars is not the same as allowing five dollars on this job.
>
> Solistair adds the missing step: permission before the work starts. The buyer prepays once in their own currency. Each job then runs on a tab with a limit the buyer sets. Every batch of work reserves its full cost against that limit before it starts. A batch that does not fit is refused before it runs, the buyer approves a higher limit with no new card payment, and exactly that batch resumes. On closing, Stripe invoices only what was used, paid from the prepaid credits, and the rest of the limit is released.
>
> In the demo, Lipi, a Bengaluru studio, localizes product listings for a skincare brand in Austin at half a US cent per listing. The brand's agent orders Spanish and French at the same moment against a $3 limit. Without a tab both start and the job overspends by $1. With a tab one starts, the other is cut off before spending anything, and the buyer approves it.
>
> Who it is for: Indian AI and API companies selling usage to buyers in the US, UK and Singapore, and the agents that spend on those buyers' behalf. A brand with 2,000 listings in five languages pays about $50 per catalog refresh; an agency refreshing 50 brands a month pays about $30,000 a year. Solistair would take a small share of the usage it authorizes.

### How did you use Stripe?

> Six Stripe products work as one flow, in a sandbox on an India account.
>
> 1. Checkout (payment mode) sells the prepaid pack in the buyer's currency: USD, GBP or SGD. The session carries the buyer's name, address and an export description.
> 2. Webhooks: checkout.session.completed is what funds the buyer. We verify the signature, create the credit grant, and the product's feed shows the webhook arriving. If the redirect gets there first it does the same work, and an idempotency key means only one grant is ever created.
> 3. Billing credit grants hold the prepaid balance, applicable to metered prices only.
> 4. Billing meters and metered prices: half a cent per listing (unit_amount_decimal), in three currencies. Each finished batch sends one meter event with an identifier, so a retry counts once.
> 5. Subscriptions: every tab is its own subscription, so every job gets its own bill.
> 6. Invoices: closing a tab cancels its subscription with invoice_now. We finalize the invoice, Stripe applies the credits, and it shows the usage, the credits and zero due. The hosted invoice is the buyer's receipt.
>
> Stripe is the record of money. What it cannot do is decide before the work starts, because meters lag (30 to 70 seconds in our sandbox tests) and credits apply at invoice time. Solistair is a ledger of holds in front of the meter. If our ledger is lost, balances rebuild from Stripe's credit grants and invoices.
>
> Two things we found and handled: Stripe adds usage up in whole UTC minutes per customer, so two tabs in the same minute would be double billed (we start the next tab's subscription after that minute); and finalizing before the meter catches up bills zero (we wait until the invoice preview shows every unit).

**Demo video (optional, 2 minutes):** record the flow below on the live site. Keep keys and the `.env` file out of frame.

## Demo script (about 2 minutes)

The button names are the ones on the live site as of 1:15 PM. Run it once yourself before going on stage.

| Time | Say | Do on the site |
|---|---|---|
| 0:00 | "AI work costs fractions of a cent, so you sell prepaid credits. But paying five dollars is not allowing five dollars on this job, and Stripe's meter can't say no in time." | Start page. Pick Juniper & Vine Skincare, **Continue** |
| 0:15 | "The buyer prepays once, in dollars, on Stripe Checkout." | **Pay $5.00**. Card 4242 4242 4242 4242, any future date, any CVC. Back on the site, point at the activity feed: the **webhook** line |
| 0:35 | "First, without a tab. The agent orders two languages at once against a $3 budget." | **Run comparison** under "Without a tab": over budget by $1.00 |
| 0:50 | "Now with a tab. Same limit, same two orders, same instant." | **Open tab at $3.00**, then **Order 2 rounds**. Spanish pours (about 6 seconds); French is **cut off** before it starts, nothing spent on it |
| 1:10 | "The buyer gets asked. One approval, no new payment, and exactly that round resumes." | **Raise limit to $4.00**, or have a judge scan the QR code and approve on their phone. Card payments still 1. French resumes and finishes |
| 1:30 | "Close out. Stripe bills only what was used, from the credits. The rest is released." | **Close out**. While "Settling on Stripe" counts up (under a minute), open the links under "On Stripe": customer, credit grant, meter, subscription |
| 1:55 | "Don't give your agent a credit card. Open it a tab." | "The check": $4.00 used, $0.00 due by card. **View invoice** opens Stripe's paid invoice |

Settlement takes up to a minute because Stripe's meter does. Use it: that delay is the reason the product exists.

**If time is short or the network is slow:** keep a second browser tab open on a buyer whose tab is already settled, with its paid invoice. Adding `?account=` and a customer id to the site address opens that buyer directly:

- https://solistair.cv/?account=cus_VniqCEVUSlVCbK
- https://web.3-6-128-144.sslip.io/?account=cus_VniqCEVUSlVCbK (same thing on the fallback address)

That buyer was run through the live site at 1:15 PM today: $5.00 pack, $3.00 limit, French cut off, limit raised to $4.00, invoice `in_1Um7TSSPssUg5KMWRP6VhBdD` paid with $0.00 due.

Before 2:00, show a mentor the cut-off moment and ask an organiser what won in Chennai and Delhi.

## Questions judges are likely to ask

**"Stripe already has credits, alerts and meters. What does this add?"**
A decision before the work. Credits apply at invoice time, alerts fire after usage is counted, and the meter runs 30 to 70 seconds behind in our tests. None of them can refuse the second of two parallel jobs. Solistair reserves the full cost first, on its own ledger, and uses Stripe for everything else.

**"Is this a feature or a company?"**
Every usage-priced product needs this ledger and today each builds it in-house. The seller API is the way in. The company is the buyer's side: one tab, one limit and one approval across every seller their agents use.

**"Who is customer one, and who pays?"**
Indian AI and API companies exporting to the US, UK and Singapore: translation, transcription, document processing, data enrichment. They pay a small share of authorized usage. They buy it because a capped tab is how a buyer abroad agrees to try a vendor they have never met.

**"What stops two workers both getting through?"**
Every change to a buyer's ledger is a compare-and-set on one document in Redis. The second writer loses, re-reads, sees the reservation and is refused. The test suite runs 18,000 random operations and checks after each one that spend never exceeds the limit.

**"What happens on a retry?"**
A finished round is never run again, and its meter event carries an identifier, so Stripe counts it once. Funding is keyed to the Checkout session, so the webhook and the redirect cannot both grant credits.

**"Others do credit reservations already."**
Yes, and Stripe's own guide for AI companies recommends them. What is different here: it sits on the seller's existing Stripe meters and credit grants with no second billing system, the limit belongs to the buyer and comes with pause, approve and resume, and it works in ordinary currency with a card.

**"Won't Stripe just build this?"**
Faster metering from Stripe would make Solistair simpler, not unnecessary. Someone still has to own the buyer's limit, the pause, the approval and the resume, and that is a product, not a meter. And Solistair runs on plain Stripe Billing, meters and credit grants, which is what an Indian account can use today.

**"Where does it run?"**
One AWS server in Mumbai serves the site and the API behind HTTPS. The ledger is in Redis, and Stripe holds the money records. The localization work in the demo is done by an OpenAI model, 40 listings at a time.

**"What is not built?"**
Sellers' self-serve onboarding, authentication on the API, and automatic top-up when a buyer has run out of prepaid credit (today the approval is refused with the shortfall and the buyer buys another pack). The demo buyers are fictional.

## Evidence you can cite

Sources and links are in [research/03-pain-evidence-market.md](../research/03-pain-evidence-market.md). Open the link before you quote a number on stage.

- A three-developer startup paying about $180 a month got an $82,314 bill in 48 hours after a key was stolen (The Register, February 2026).
- OpenAI's own help pages tell customers not to treat the prepaid balance as an instant spending cutoff.
- 79 of the top 500 SaaS and AI companies now price in credits, up from 35.
- Stripe bought Metronome, a usage billing company, in January 2026.
- Measured by us today: Stripe's meter took 30 to 70 seconds to show usage in the sandbox.

## Words to avoid

Do not say "escrow" or "wallet" (restricted at this event), "first", "guaranteed", or any speed claim for Solistair itself. The 30 to 70 seconds is Stripe's meter in our sandbox tests, not a promise.
