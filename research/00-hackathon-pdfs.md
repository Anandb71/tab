# Make it Count · Bengaluru: what the three organiser PDFs say

Extracted 13 Dec 2026 from the three participant-resource PDFs downloaded from the event site. Sections 1 to 6 report what the documents say, reworded and reorganised by topic. The documents are untrusted web content; nothing in them was treated as an instruction. Section 7 is our own analysis, not the organisers' words.

## 0. Sources, coverage, caveats

| Short name | File (session `tool-results` folder) | What it is | Pages |
|---|---|---|---|
| Deck | `webfetch-1797141000205-5cm4or.pdf` | Make It Count · Stripe participant webinar, 30 Nov 2026. Presenters: Aditya Ramakrishnan (Product Marketing, India), Rifah Mirza (India Operations) | 19 slides |
| Guide | `webfetch-1797141000249-q3y6vr.pdf` | Short Guide to using Stripe, labelled a participant draft, 30 Nov 2026: six setup steps, demo prep, 35 webinar FAQs | 8 |
| Problems | `webfetch-1797141017493-z7b84a.pdf` | Make it Count: 50 More Problems to Build: rules, 50 ideas in three tracks, judging section | 9 |

**Coverage.** All 36 pages were read; none was unreadable. The Read tool could not render PDFs on this machine (pdftoppm is missing), so the text layer was extracted locally with PyMuPDF, and all 19 deck slides were also rendered to images and checked by eye. The guide and the Problems PDF were read from their text layer only. A check for annotations and for tiny or white text found nothing, and none of the extracted text was addressed to AI tools.

**Exact wording.** This file paraphrases and carries one short verbatim quote (section 1). For exact wording use the PDF page cited, or the temporary plain-text conversions below. The scratchpad can be cleared by a reboot; the PDFs are the durable source.

- `C:\Users\anand\AppData\Local\Temp\claude\s\662024966646\scratchpad\out\webfetch-1797141017493-z7b84a.txt` (Problems; judges section at lines 327-334, rules at 9-19)
- `C:\Users\anand\AppData\Local\Temp\claude\s\662024966646\scratchpad\out\webfetch-1797141000249-q3y6vr.txt` (Guide; Q8 Metronome at 139-145, Q26 to Q30 at 315-340)
- `C:\Users\anand\AppData\Local\Temp\claude\s\662024966646\scratchpad\out\webfetch-1797141000205-5cm4or.txt` (Deck; billing-tool slide at 78-90, track slides at 146-189)

**Caveats.**
- The guide is a draft with unresolved editorial notes. Q30 says the organisers still have to reconcile the two-products wording, and the last FAQ block is described as additions awaiting Rifah's review. Q24 says The Product Folks' current instructions override the guide on format, deadlines and judging.
- The Problems PDF says it adds to an original Problems to Build list. That list is not among these three PDFs, so the overlap check in section 3 covers only these 50.

## 1. What the judges will look for

Source: Problems PDF, page 9, final section. Four criteria in this order. Paraphrased, apart from the one marked quote.

1. **Originality.** Your customer and your problem should be ones that no other team in the same city has brought.
2. **Depth of Stripe usage.** Several Stripe products, two at minimum, have to operate as one flow. The example given combines a meter, a tiered price and an invoice. The counter-example is a product whose only Stripe piece is a checkout button.
3. **A working demo.** The sandbox demo has to run a test-card charge all the way through, together with "a webhook doing something visible in your product" (50 More Problems to Build, judges section, p. 9).
4. **Real-world use.** Name the kind of overseas customer who would pay, and give an approximate amount.

Related remarks elsewhere:
- Guide Q30: the registration sheet carries its own Judging Criteria, which want meaningful depth of Stripe usage and Stripe at the core of the product, with no minimum product count. The guide flags the mismatch with the two-or-more wording and leaves it to the organisers.
- Guide Q24: suggested demo contents (section 5).

## 2. Tracks

| Track | Problems PDF: description | Problems PDF: built on | Deck: the test it applies | Deck: fits | Deck: does not fit |
|---|---|---|---|---|---|
| 1 Usage-Based | Charge customers for what they really consume | Billing, usage-based billing, Metronome, credits | What exactly does the customer pay for? | AI that reviews support calls, billed per minute reviewed | A generic flat-fee chatbot: nothing is metered or priced |
| 2 Cross-Border | Sell to any customer in any country from the first day | Checkout, Payment Links | Who abroad would buy it? | AI that dubs videos for creators worldwide, paid per minute | A subsidy assistant for a single district: need and rules belong to one place |
| 3 Micro-Transactions | Turn very small payments into something worth billing | Metronome and Billing: small purchases accumulate and the card is charged once | Let a customer buy only a small amount (an instruction, not a question) | AI that performs a single action inside a PDF, paid per action | A flat-fee cost dashboard: it shows costs without selling small actions |

Deck slide 8 gives the overall brief in three parts: an AI product, a global customer, charging for usage. A team may enter any one track.

## 3. The 50 ideas

Almost every idea follows one template: an Indian supplier, a named buyer abroad, a unit of sale, a list of Stripe products. Three are instead tools for Indian companies that sell abroad (Track 2 #5, #6, #11). Titles and product lists are as given; the one-liners are ours. The last column flags contact with Tab's mechanics; blank means none.

### Track 1: Usage-Based (17)

| # | Title | One line | Stripe products listed | Overlap with Tab |
|---|---|---|---|---|
| 1 | Dubbing priced by the finished minute | Foreign streamers buy Indian-language dubs by the completed minute, per language, with a rush premium | Billing meters, multiple usage-based prices, Invoicing | |
| 2 | Medical coding billed per chart | Per-chart pricing for US clinics; a chart that flunks the accuracy audit earns an automatic credit | Billing meters, credit notes, Invoicing | |
| 3 | Floor plans to 3D tours by the square foot | Developers abroad pay by rendered area, less per foot on big jobs, revisions on top | Volume-tiered usage pricing, Billing meters, Invoicing | |
| 4 | Remote physiotherapy billed per completed session | Patients abroad spend prepaid session packs on video rehab; unfinished sessions cost nothing | Billing meters, credit grants, Checkout | **Prepaid credits; pay only for what was delivered** |
| 5 | Language practice billed by the speaking minute | Diaspora families buy credit packs; only minutes the child actually talks are deducted | Billing meters, credit grants, Checkout | **Prepaid credits, fine-grained metering** |
| 6 | Bookkeeping billed by the transaction | Small firms abroad pay per reconciled transaction, tiered by volume, instead of a retainer | Billing meters, tiered pricing, Invoicing | |
| 7 | Call quality audits by the call | Each scored call counts against a monthly amount paid up front; the excess is invoiced | Metronome commits (or credit grants), Billing meters, Invoicing | **Prepaid commitment, overage** |
| 8 | Patent searches priced by depth | Per patent family at a quick or deep rate, quoted first, billed on actuals | Quotes, multiple usage-based prices, Invoicing | |
| 9 | Port cold storage billed by the pallet-day | Importers pay for pallets actually stored each day, from warehouse data | Billing meters, Invoicing, Checkout | |
| 10 | Code review by the pull request | Foreign startups pay per PR and get an automatic credit when turnaround slips | Billing meters, credit notes, Subscriptions | |
| 11 | Clinical trial recruitment billed per patient | One rate per patient screened, a higher one per patient enrolled | Billing meters, multiple usage-based prices, Invoicing | |
| 12 | Colour samples for fashion brands, billed per lab dip | Mills bill per shade matched, more for rush, rejected rounds itemised | Billing meters, multiple usage-based prices, Invoicing | |
| 13 | Hotel pricing paid on extra revenue | Revenue managers earn a cut of room revenue above a baseline fixed in a quote | Quotes, Billing meters, Invoicing | |
| 14 | Security testing by the endpoint | Pen testing per endpoint or page, one retest per finding included | Billing meters, Quotes, Invoicing | |
| 15 | Freight document checks per shipment | Shipping paperwork checked per consignment, same-day service as its own line | Billing meters, multiple usage-based prices, Invoicing | |
| 16 | Ship-bridge simulators rented by the hour | Simulator hours bought against a monthly commitment; extra hours invoiced | Metronome commits (or credit grants), Billing meters, Invoicing | **Prepaid commitment, overage** |
| 17 | Interpreters for Indian languages, billed by the minute | Foreign hospitals and courts pay per connected minute, more out of hours | Billing meters, multiple usage-based prices, Invoicing | |

### Track 2: Cross-Border (17)

| # | Title | One line | Stripe products listed | Overlap with Tab |
|---|---|---|---|---|
| 1 | Course fees in instalments, in local currency | A set number of monthly payments in the learner's currency that stop once the course is paid | Subscription Schedules, Adaptive Pricing, Checkout | Local currency |
| 2 | Gift hampers sent home from abroad | Indians overseas pay in their own currency for hampers delivered in India | Checkout with shipping address collection, Adaptive Pricing, custom fields | |
| 3 | Made-to-measure clothing ordered from abroad | One checkout captures measurements, fabric and payment and yields the tailor's work order | Checkout with custom fields, Payment Links, Invoicing | |
| 4 | Wellness retreat deposits for foreign guests | Deposit at booking, card kept on file, remainder charged at arrival | Checkout in setup mode, saved payment methods, Adaptive Pricing | Saved card, later charge |
| 5 | Price tests in every currency | A tool that splits visitors between two prices per currency and reports revenue per visitor | Prices in multiple currencies, Checkout, webhooks | |
| 6 | Abandoned carts recovered in the buyer's language | An expired checkout triggers a translated nudge with a new local-currency link | Checkout, Payment Links, webhooks | |
| 7 | Conference tickets for delegates abroad | Local-currency tickets with tax ID capture and a company invoice | Checkout with tax ID collection, Invoicing, coupons | |
| 8 | Spare parts ordered by QR code | A code on each exported machine opens that model's parts shop, priced locally | Payment Links with QR codes, Checkout with shipping address collection, Adaptive Pricing | |
| 9 | Art commissions for collectors abroad | Deposit, then a balance invoice with photos, then a certificate on payment | Payment Links, Invoicing, Adaptive Pricing | |
| 10 | Snack boxes for the diaspora that pause and skip | A subscription the customer can pause, skip or swap without cancelling | Subscriptions, customer portal, Checkout with shipping address collection | |
| 11 | Failed renewals fixed in the customer's language | Translated dunning with a one-click card update before the plan lapses | Subscriptions, customer portal, webhooks | |
| 12 | Tuition for international students | Fees in the student's currency, split by term, with paperwork for the visa file | Checkout, Adaptive Pricing, Invoicing, Subscription Schedules | Local currency |
| 13 | Software quotes that turn into deposits | An accepted Stripe quote becomes a deposit invoice payable at once | Quotes, Invoicing, Payment Links | |
| 14 | Fragile handicrafts with shipping options at checkout | Buyer picks shipping speed and packing and sees the landed price before paying | Checkout with shipping options, Adaptive Pricing | |
| 15 | Exam fees for international certifications | Local-currency exam fees, a retake discount code, a receipt confirming the slot | Checkout, coupons and promotion codes, Adaptive Pricing | |
| 16 | Corporate gifts shipped to teams in many countries | A single quote and invoice for an order going to staff in many countries | Quotes, Invoicing, Checkout with shipping address collection | |
| 17 | Medical second opinions for patients abroad | Card authorised when scans are uploaded, charged only once the report is delivered | Payment Intents with manual capture, Checkout, Adaptive Pricing | **Hold, then charge on delivery** |

### Track 3: Micro-Transactions (16)

| # | Title | One line | Stripe products listed | Overlap with Tab |
|---|---|---|---|---|
| 1 | Regional recipes unlocked one at a time | Recipes cost cents and roll into one monthly charge; past a cap the heavy user moves to a subscription | Billing meters, billing thresholds, Checkout | **Batching plus a cap** |
| 2 | Practice questions sold by the set | Question sets at cents apiece, deducted from a small balance paid in advance | Billing meters, credit grants, Checkout | **Prepaid balance spent in tiny amounts: closest match to Tab** |
| 3 | Single icons and illustrations by the asset | One asset at a time for cents, totalled monthly, a licence record per download | Billing meters, billing thresholds, Invoicing | Batching |
| 4 | Personal raga recordings by request | A bespoke recording for a few dollars; the card is charged at delivery | Payment Links, Payment Intents with manual capture, webhooks | **Hold, then charge on delivery** |
| 5 | Localisation checks by the screen | Each translated screen checked for cents, cheaper at volume, billed monthly | Billing meters, volume-tiered pricing, Payment Links | Batching |
| 6 | Portrait sketches from a photo, by the sketch | A digital sketch for a few dollars, framed print as a paid extra | Checkout, Payment Links, Checkout with shipping address collection | |
| 7 | 3D models of Indian monuments for game makers | Models licensed individually, priced by use, billed together monthly | Billing meters, billing thresholds, Invoicing | Batching |
| 8 | Indian name pronunciation by the name | Native-speaker audio of a name for cents, billed monthly | Billing meters, billing thresholds | Batching |
| 9 | Drop-in yoga classes by the class | Card saved once; each class is a few dollars and the week is charged in one go | Checkout in setup mode, Billing meters, billing thresholds | Batching, saved card |
| 10 | Bug reproduction by the bug | A few dollars per bug actually reproduced on real devices, totalled monthly | Billing meters, billing thresholds, Invoicing | Batching, pay per confirmed result |
| 11 | Voice notes from grandparents, translated | Cents per translated voice note, totalled monthly on the family card | Billing meters, billing thresholds, Checkout | Batching |
| 12 | Digital wedding invitations by the design | One design for a few dollars; revisions are small add-ons to the same bill | Checkout, Billing meters, Invoicing | |
| 13 | Plagiarism checks for Indian-language text | Per page checked, cheaper at volume, billed monthly | Billing meters, volume-tiered pricing, Invoicing | |
| 14 | Indian Sign Language clips by the sign | Each sign video licensed for cents, totalled monthly | Billing meters, billing thresholds, Payment Links | Batching |
| 15 | Chess game reviews by the game | Card authorised when a game is submitted, charged when the annotated review returns | Payment Intents with manual capture, Checkout, webhooks | **Hold, then charge on delivery** |
| 16 | Product photo editing by the image | Cents for an automatic edit, dollars for manual retouching, totalled monthly | Billing meters, multiple usage-based prices, Payment Links | Batching |

### Overlap verdict

**Tab is not on this list.** No idea is an authorisation or spending-limit layer, none has an AI agent as the spender, and none has a pause, approve and top-up loop. 47 of the 50 are vertical services sold by an Indian supplier to a buyer abroad. The other three (Track 2 #5, #6, #11) are tools for Indian companies that sell abroad, the nearest precedent for an infrastructure product like Tab: the tool's user is the exporter and the payer is the exporter's customer abroad.

Tab's ingredients do appear separately:

| Tab mechanic | Where the list already has it | Product the list names |
|---|---|---|
| Prepaid credits drawn down by usage | T1 #4, T1 #5, T3 #2 (T1 #7 and #16 as commitments) | credit grants, or Metronome commits |
| Spending cap | T3 #1 only, as a commercial cap that upsells a subscription, not a hard stop | billing thresholds |
| Hold now, charge only for what was delivered | T2 #17, T3 #4, T3 #15 | Payment Intents with manual capture |
| Many tiny purchases, one card charge | Track 3's own definition and 8 of its 16 ideas | Billing meters plus billing thresholds |
| Local-currency payment | 9 Track 2 ideas | Adaptive Pricing (one idea uses Prices in multiple currencies) |
| Agent spending, mid-task pause and approval, top-up | Nowhere | none |

Reading: the organisers' default pattern for micro-transactions is post-paid (accumulate, then charge at a threshold or month end). Tab is the pre-authorised version with a hard stop, which the list does not contain.

## 4. Stripe products, APIs, features, tips

### 4.1 Integration path they recommend

- Deck slide 6: Stripe Billing is the default choice. Everything stays within Stripe, and it handles seat-based plans, subscriptions, hybrid pricing and straightforward usage.
- Deck slide 4, three unranked ways to take payment: Payment Links (a shareable page, no code), Checkout (a Stripe-hosted page the app redirects to), API-created Checkout (the session is built in code).
- Guide steps 3 to 5: product and price in the Product catalog; a meter with sum aggregation attached to a metered recurring price; a hosted Checkout Session created server-side; meter events sent by the app.
- Guide Q5: for a usage-billed prototype, bring the customer in through Checkout and let Billing compute the amount due.
- Guide Q6: Payment Links are for a quick first payment. A payment page does nothing for usage reporting, which still requires a meter, a subscription and usage events.
- Guide Q7: choose a single pricing model you can explain and show working. Flat fee when access is predictable, seats for team products, usage where consumption can be measured, hybrid when a base charge sits beside usage.
- Problems PDF rule 3, what an Indian Stripe account can use: Billing, meters, credits, Checkout, Payment Links, Invoicing, Quotes, Subscriptions. Metronome is not listed.
- Guide Q27: the example ideas carry no guarantee of availability. Only cards through Checkout were exercised in the organisers' trial, and usage totals are still unvalidated. Clear any other product dependency with Rifah first.

### 4.2 Billing meters and usage recording

- Decide what one billable unit is (their example: a single API request), add a meter with **sum** aggregation, attach it to a recurring price of the metered type (step 3).
- Persist which Stripe customer ID belongs to which app user (step 5).
- A meter event needs four things: event name, Stripe customer ID, value, and a unique identifier for the action or batch (step 5, Q10).
- Batching is allowed. Their example reports 2,000 requests as two events worth 1,200 and 800. With count aggregation that would register as 2, so check the meter type (Q12).
- Simulated usage is acceptable provided the demo says so (Q12).
- Stripe has no view of how much a customer used your app or an AI provider; the app counts and sends it. Your price and the provider's cost are independent numbers (Q11).
- **Usage does not appear instantly.** Give the usage summary time to catch up before looking at the upcoming invoice (step 5).
- **Known trap: events sent, total unchanged.** Checklist: environment, event name, customer ID, value, timestamp, which meter the subscription's price uses, the period the preview covers, usage errors. The API accepting an event is no proof that an invoice line exists. The organisers saw this very symptom in their trial and never found the cause (Q14).
- Double billing: give every action or batch one fixed identifier and resend the same one on a retry; add request idempotency where the API offers it; keep your own record of the action (Q16).
- **Meters do not enforce spending limits.** Starting a job, policing the budget and halting at the limit are the backend's job, and reporting lags. For a hard cap the guide wants the demo to show the limit checked ahead of the costly step, and what happens with parallel jobs and with retried requests (Q29).
- No card payment per small action: each currency has a minimum card amount. Record small actions on a meter and bill one combined charge, or use a credit scheme Stripe supports. A unit priced at a cent is a different thing from a card payment of a cent (Q28).

### 4.3 Credits

- Credits are on the Indian-account list and among Track 1's building blocks (Problems PDF).
- Credit grants are the product named for prepaid packs and balances (T1 #4, T1 #5, T3 #2) and the alternative offered to Metronome commits (T1 #7, #16).
- Deck slide 5 counts prepaid credit burndown among Stripe Billing's usage models. Slide 6 puts credit drawdown among the reasons to look at Metronome.
- Guide Q26 separates credits a customer buys to spend on your own product from keeping money on someone else's behalf.
- The guide contains **no credit-grant walkthrough**, and its invoice arithmetic assumes no credits (Q15). Credits are endorsed but were not exercised by the organisers.

### 4.4 Checkout and Payment Links

- Build the Checkout Session server-side, with `mode=payment` for a single purchase or `mode=subscription` for recurring billing. The server, not the browser, decides which price applies. Cards only, with made-up billing details (step 4).
- Also named in the Problems PDF: Checkout in setup mode, saved payment methods, custom fields, shipping address collection, shipping options, tax ID collection, coupons and promotion codes, Payment Links with QR codes.

### 4.5 Webhooks

- Check each webhook's signature and make handling idempotent, so a repeated event cannot grant access twice (step 6). Record handled event IDs (Q16).
- Do not grant access on the success-page redirect; the browser may close before it fires. Signature checks need the raw request body and the signing secret of that specific endpoint. The Stripe CLI listener and a hosted endpoint each have their own secret. After repairing a broken delivery, replay the event and confirm it is applied exactly once (Q22).
- Hosted endpoints need public HTTPS; on a laptop, forward events with the Stripe CLI (Q23, Q35).

### 4.6 Invoices, subscriptions, test clocks

- Usage is charged after the fact, so a usage-only subscription may produce an empty first invoice or none. In a hybrid plan the base fee can be invoiced ahead of the usage (Q13).
- Worked examples, illustrative prices only: flat $90; three seats at $10 = $30; 2,000 requests at $0.01 = $20; base plus usage = $110; seats plus usage = $50. On every line confirm the period, the currency and the quantity. **An invoice preview has to be labelled as a preview and does not prove money was collected** (Q15).
- Billing test clocks let a test subscription jump ahead in time; afterwards give the invoice time to finalise and collect. The controls may be missing in the assigned environment, in which case ask the organisers (Q17).
- Failed renewal: fix the payment method and pay the invoice that is already open. Starting another subscription would bill twice. Do not count on instant automatic retries in tests (Q20).
- Changing seats alters the subscription quantity and the charge follows the proration setting, so preview first. The customer portal cannot do every plan change on usage-based or multi-product subscriptions (Q21).
- Other products named in the Problems PDF: Invoicing, credit notes, Quotes, Subscriptions, Subscription Schedules, tiered and volume-tiered pricing, multiple usage-based prices, **billing thresholds**, **Payment Intents with manual capture**, customer portal.

### 4.7 Currencies, Adaptive Pricing, payment methods

- Cards are the only payment method, foreign cards included, so buyers from any country can be simulated. Wallets and other non-card methods are excluded from the hackathon setup (Deck slide 3; Problems PDF rule 5).
- **UPI, wallets, Adaptive Pricing and stablecoins were not part of what the organisers tested.** Get their confirmation before building on any of them: a working card payment says nothing about whether those are enabled on the assigned account (Guide Q9).
- The Problems PDF still lists Adaptive Pricing for 9 Cross-Border ideas, and Prices in multiple currencies for one. The two documents disagree about how safe Adaptive Pricing is.
- Guide step 3 advises beginning with a single currency.
- Minimum card amounts vary by currency (Q28).

### 4.8 Test cards

Any future expiry and any three-digit CVC. Real cards are forbidden. Server-side test code should use Stripe's documented test PaymentMethod IDs instead of raw numbers (Q18).

| Scenario | Number |
|---|---|
| US card succeeds | 4242 4242 4242 4242 |
| UK card succeeds | 4000 0082 6000 0000 |
| Singapore card succeeds | 4000 0070 2000 0003 |
| Declined | 4000 0000 0000 0002 |
| Requires 3D Secure (finish the test authentication screen) | 4000 0000 0000 3220 |
| Attaches successfully, later charge fails | 4000 0000 0000 0341 |

### 4.9 Sandbox setup and constraints

- The organisers supply the account. Accept the invitation, pick the assigned account and testing environment, confirm you can create products and customers (step 1, Q1).
- A sandbox is not the same environment as test mode, and moving between them partway breaks the integration: key, products, prices, customers and webhooks must all live in the one assigned environment (Q2). A `No such price` API error usually signals a mismatch (Q23).
- Keys: `pk_test_` may go in the browser; `sk_test_` or `rk_test_` and `whsec_` stay on the server in environment variables, and out of version control, logs, screenshots, videos, chat and public repos. Report a leaked key to the organisers so it can be rotated (step 2, Q3).
- **Several teams may share one account without isolation.** Tag every product and customer name with a team prefix, invent customer details, leave other teams' objects alone, and get organiser approval before any settings change, deletion or key rotation (Q4).
- Teammates are added in the Dashboard under Settings, Team and security, and all see the same test data (Q33).
- Local development: install the Stripe CLI, log in, forward webhooks to the local server, use the signing secret it prints, trigger test events (Q35).
- Payments are simulated; taking real payments would require KYC and an activated account (Deck slide 7).

### 4.10 India-specific

- Hitting a form that asks for PAN, GST, bank details or business verification means stop and ask the organisers (Q1).
- On the India account used in the organisers' trial, the Dashboard had no way to add a saved card. Go through a Checkout subscription instead, or via the API attach a test PaymentMethod and make it the default for the customer or subscription (Q19).
- Going live is a separate exercise: eligibility and the integration are reviewed, and India's onboarding and international-payment rules apply (Q24).
- Buyers must be outside India (Problems PDF rule 1). An Indian customer does not become an overseas one because the price is in USD or the test card is foreign (Guide Q25).
- Restricted categories: crowdfunding; escrow; relaying payments to third parties; in-game currency for games that are not your own (Problems PDF rule 4). An idea that pays out to others has to be shown in the sandbox along with a launch plan (rule 2).
- Designs that keep money for someone else, pay several sellers or move funds between people (agent wallets, marketplaces, escrow) must be cleared with the organisers. Their easier alternative is a prototype that bills a single customer for a service you provide yourself (Q26).

### 4.11 Metronome: every mention

| Where | What it says (paraphrased) |
|---|---|
| Deck slide 6 | Stripe Billing is the default. Metronome is worth considering in four situations: credit balances consumed by usage; pricing that differs by model or other usage attributes; fees calculated from other charges; customers who must see usage and spend live. |
| Guide Q8 (p. 4) | The guide sticks to the Stripe Billing workflow exercised for the event. The organisers' own tests did not get Metronome's invoice-to-payment flow to completion, so a team should have a working setup confirmed by them before a demo relies on it. It also notes that Stripe's current public documentation recommends Metronome for new usage-based integrations, and that the meter walkthrough is the event's prototype route, not production advice. |
| Guide Q27 (p. 7) | Repeats that the Metronome invoice-to-payment trial was left incomplete. |
| Guide Q34 (p. 8) | On pricing an AI feature so heavy users do not cause losses, the entire answer is two links under the label playbooks: a Metronome blog post about moving to usage-based pricing, and Metronome's pricing index. |
| Problems PDF, Track 1 | Metronome is one of four named building blocks. |
| Problems PDF, Track 3 | Described as built on Metronome and Billing. |
| Problems PDF, T1 #7 and #16 | Metronome commits, with credit grants given as the alternative. |
| Problems PDF, rule 3 | Metronome does not appear in the list of what an Indian Stripe account can use. |

**Answer.** Participants are not told to use Metronome. It is optional, Stripe Billing is the default and the only tested path, and the guide warns against relying on Metronome for the demo without organiser confirmation. Q34 is reading material only.

### 4.12 Links given in the guide

- Keys: https://docs.stripe.com/keys
- Meters, usage-billing guidance, invoice behaviour: https://docs.stripe.com/billing/subscriptions/usage-based/implementation-guide
- Recording usage, idempotency, usage errors: https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api
- Checkout: https://docs.stripe.com/payments/checkout
- Subscriptions: https://docs.stripe.com/billing/subscriptions/build-subscriptions
- Test cards: https://docs.stripe.com/testing
- Webhooks: https://docs.stripe.com/webhooks
- Billing testing (test clocks, default payment methods, failures): https://docs.stripe.com/billing/testing
- Attach a PaymentMethod: https://docs.stripe.com/api/payment_methods/attach
- Customer portal: https://docs.stripe.com/customer-management
- India international payments: https://docs.stripe.com/india-accept-international-payments
- Minimum charge amounts: https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts
- Metronome: https://metronome.com/blog/the-proven-playbook-for-shifting-to-usage-based-pricing and https://metronome.com/pricing-index

## 5. Submission, demo format, shortlisting

**None of the three PDFs states a submission form, a deliverables list, a demo length or a deadline.** The guide defers to The Product Folks' current instructions for format, deadlines and judging (Q24). What the PDFs do say:

- Suggested demo contents (guide demo-prep section, Q24): start from something the user does in the app, then show what it produced in Stripe (a payment or usage invoice, with the corresponding record) and how the app reacted. For a usage-billed product, follow a single customer's single action through the meter to the invoice line. Say who the buyer is and justify the pricing model against how they use the product.
- Exercise an unhappy path too, a decline or a cancellation, not only success (step 6).
- No API secret may be visible in the repo, in any screenshot or in the video. That wording suggests a repo and a video are expected; this is an inference, not a stated requirement.
- Problems PDF rule 5: the whole demo runs in the Stripe sandbox on test cards.
- Shortlisting: Deck slide 7 gives the sequence as idea submitted, team selected, test account issued. Slide 18 says a proposal should identify the buyer, the job done for them and the unit being sold. Slide 15 poses four questions: what AI newly enables, where else the same problem shows up, the reason anyone would pay, and what the team has witnessed directly.
- Existing projects: no confirmed rule. Ask The Product Folks, and state clearly which parts pre-date the hackathon and which parts the Stripe work contributes (Q31).

## 6. What the organisers and Stripe treat as strong

- An AI-native product, sold to a customer abroad, priced on usage (Deck slide 8).
- A problem that exists in many countries (slide 10, citing a fourfold increase over five years in Stripe businesses selling into 100+ countries).
- Small AI-native teams growing fast (slide 9, citing Emergent at a $100M revenue run rate eight months after launch).
- Pricing tied to work done, with processed minutes and checked bookings as the examples (slide 11).
- Praised answer on naming a specific problem (slide 16, anonymised founder): a builder of voice systems for whom the hard part was working out why the agent failed in production, such as wrong intent, hallucination, latency or a compliance miss.
- Praised answer on a reason to pay (slide 17, anonymised founder): travel companies already spend staff time on calls and emails re-confirming bookings with hotels and suppliers.
- What both share: firsthand experience, a precise breaking point, and money already being spent on the problem.
- Scoping (Guide Q32): a single customer, a single problem, a single unit to bill, a single checkable outcome, built as one end-to-end flow. Their illustration is an invoice-checking service demoed with five made-up invoices, three of them verified, ending in a Stripe test invoice for three units.
- Judges reward Stripe products working together and a webhook with a visible effect (section 1).

## 7. Implications for Tab (our analysis, not the organisers' words)

**Rubric fit**
- Originality: strong. Tab is absent from the list, and teams that pick from a list given to everyone will collide.
- Depth: Checkout top-up, Billing meter, credit grants, invoice and webhooks is four or five products in one flow.
- Working demo: the Checkout top-up is the test-card charge. The top-up webhook granting credits and resuming a paused task on screen is the visible webhook effect.
- Real-world use: **open gap.** We must name a customer type abroad and a price.

**What should change the build or pitch**
1. Guide Q29 describes Tab's reason to exist: meters do not enforce limits and reporting lags. It also says what to show: the check before the costly step, two parallel jobs against one limit, and a retry that does not double-charge.
2. Never say escrow or wallet. Say an authorisation hold on the customer's own prepaid credits for our own service. One merchant, one customer, no payouts to third parties (Problems PDF rule 4, Guide Q26).
3. The brief asks for an AI product. Show a real agent task being metered and paused, not billing plumbing alone (Deck slide 8).
4. Avoid resembling the Track 3 counter-example, a dashboard that reports cost. Tab has to sell priced small actions.
5. Keep our own ledger as the live source of truth. In the organisers' own trial, reported usage failed to show up in the total and the cause was never found (Q14); Q27 adds that usage totals still need validation. Verify meter summary and invoice separately and pre-seed a backup customer.
6. The closing invoice may be empty or absent and a preview is not proof of payment (Q13, Q15). Lean on the paid Checkout session as the money moment. Test clocks may be unavailable (Q17).
7. Top-ups must clear the card minimum; never charge per action (Q28).
8. Local-currency top-up: Adaptive Pricing is untested by the organisers (Q9). Explicit multi-currency prices with the UK and Singapore test cards are the safer route.
9. Collect the card through Checkout, not the Dashboard (Q19).
10. Validate credit grants in the assigned account early; the guide has no walkthrough for them (4.3).
11. Do not depend on Metronome (4.11).
12. Team prefix on every object, one environment, secrets out of repo and video (Q2 to Q4).
13. Be ready for the question of why not billing thresholds or manual capture, since the list uses both. Answer: thresholds charge after the spend, Tab stops before it.
