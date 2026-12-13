# 03 · Pain evidence and market size for "Tab"

Prepared 13 Dec 2026 (hackathon day) for a 2-minute pitch. Every link was opened or searched today.

**Tags**

- **[V]** I opened the page today and read the text.
- **[S]** Taken from a search-engine summary of the cited page; I did not open the page itself (or it geo-redirected to the India version). Open it before it goes on a slide.
- **UNVERIFIED** Could not be confirmed. Do not say it on stage.

**Notes**

- Source wording is paraphrased throughout, except one short verbatim line from OpenAI. For an exact sentence on a slide, open the link and copy it: every vendor line below is on the linked page.
- The Firecrawl helper failed (no key found), so all research used WebSearch and WebFetch.
- Percentages marked "our arithmetic" are computed from the cited fee schedules, not quoted from a source.

---

## (a) Pitch ammunition: the 10 strongest facts, ranked by punch

1. **$82,314.44 in about 48 hours.** A three-developer startup in Mexico that normally paid about $180 a month was billed $82,314.44 after its Google Cloud API key was compromised on 11–12 Feb 2026 and used for Gemini. Google's representative pointed to the shared-responsibility model and would not say whether the charges would be waived. [V] The Register, 3 Mar 2026: https://www.theregister.com/2026/03/03/gemini_api_key_82314_dollar_charge/
2. **OpenAI tells customers its own prepaid balance is not a limit.** Its help center says access may not stop immediately when credits run out, that usage during the lag can appear as a negative credit balance, and: "Do not rely on the prepaid balance as an instantaneous spending cutoff." [V] OpenAI Help Center (page showed it was updated 11 days before 13 Dec 2026): https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-billing
3. **Cards cannot carry sub-cent prices.** Stripe's minimum charge is $0.50, set (per Stripe) so the fee does not exceed the charge, and the standard US fee is 2.9% + 30 cents. On a 50-cent charge the fee is 31 cents, 63% of the payment (our arithmetic); an illustrative $0.002 model call is 1/250th of the minimum. [V] minimums: https://docs.stripe.com/currencies · [S] US fees: https://stripe.com/pricing
4. **Credit pricing more than doubled in one year.** 79 of the 500 companies in the PricingSaaS 500 Index now sell a credit model, up from 35 at the end of 2024 (+126%). Figma, HubSpot and Salesforce are among the additions. [V] Growth Unhinged (Kyle Poyar with PricingSaaS), 7 Jan 2026: https://www.growthunhinged.com/p/2025-state-of-saas-pricing-changes
5. **Stripe paid a reported $1 billion for usage billing.** Stripe closed its Metronome acquisition on 14 Jan 2026; Patrick Collison said the shift to usage-based models will be a defining feature of the next decade for the industry, and named OpenAI, Anthropic and NVIDIA as Metronome users. [V] https://stripe.com/newsroom/news/stripe-completes-metronome-acquisition · Price is not disclosed by Stripe; about $1B per eight sources, [S] Upstarts Media, 3 Dec 2025: https://www.upstartsmedia.com/p/scoop-stripe-pays-1-billion-for-metronome
6. **An agent turned a $200 month into a $1,000 week.** After Replit launched Agent 3 on 10 Sep 2025, one user reported spending about $1,000 in a week, having never exceeded $180–200 a month for similar work; another lost $70 in one night and paid $20 for a single prompt. [V] The Register, 18 Sep 2025: https://www.theregister.com/2025/09/18/replit_agent3_pricing/
7. **Cursor had to apologise and refund.** After moving its Pro plan from request limits to $20 of included usage on 16 Jun 2025, Cursor published an apology on 4 Jul 2025 and offered full refunds for unexpected usage charges incurred between 16 Jun and 4 Jul. [V] https://cursor.com/blog/june-2025-pricing · [S] TechCrunch, 7 Jul 2025: https://techcrunch.com/2025/07/07/cursor-apologizes-for-unclear-pricing-changes-that-upset-users/
8. **Stripe Billing records spend; it does not authorize it.** Stripe's docs say billing credits are applied to an invoice only when the invoice is finalized, and that meter events are processed asynchronously, so usage summaries and upcoming invoices may not yet reflect recent events. [V] https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits · [V] https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api
9. **Agents are about to do the buying.** Gartner predicts that by 2028, 90% of B2B buying will be AI-agent intermediated, pushing more than $15 trillion of spend through agent exchanges. [S] Gartner press release, 21 Oct 2025: https://www.gartner.com/en/newsroom/press-releases/2025-10-21-gartner-unveils-top-predictions-for-it-organizations-and-users-in-2026-and-beyond
10. **Indian cards make automatic usage billing slow by regulation.** For off-session charges on India-issued cards, the customer must get a pre-debit notice at least 24 hours ahead with the exact amount, Stripe waits 26 hours before charging, every charge above ₹15,000 needs fresh customer authentication, and without a mandate the payment is declined. This applies to non-Indian Stripe businesses too. [V] https://docs.stripe.com/india-recurring-payments

**Bench (use in Q&A)**

11. Stripe's own agent rail confirms the floor: in Machine Payments, card payments through Shared Payment Tokens have a US$0.50 minimum; sub-cent increments exist only inside MPP sessions, which settle in stablecoin with a 0.01 USDC minimum. [V] https://docs.stripe.com/payments/machine
12. Vercel: setting a budget does not stop usage by itself; spend is checked every few minutes, so pausing is not instantaneous and usage can keep accruing for several minutes. [V] docs last updated 18 Sep 2026: https://vercel.com/docs/spend-management
13. Google Cloud: an alerts-only budget does not cap usage or spending, and cost reporting lags actual usage. [V] https://docs.cloud.google.com/billing/docs/how-to/budgets
14. Lightspeed led the $21.6M seed of Paid, an agent-billing startup (28 Sep 2025). [S] https://techcrunch.com/2025/09/28/paid-the-ai-agent-results-based-billing-startup-from-manny-medina-raises-huge-21m-seed
15. McKinsey: agentic commerce could orchestrate $3–5 trillion globally by 2030. [S] Oct 2025: https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-agentic-commerce-opportunity-how-ai-agents-are-ushering-in-a-new-era-for-consumers-and-merchants

---

## (b) Why now (3 sentences)

Usage pricing became the default in 2025: credit models among the top 500 SaaS and AI companies went from 35 to 79 in a year, and Stripe paid a reported $1 billion for Metronome while calling usage-based models the defining shift of the next decade. Agents now spend without a human watching, and the bill shocks are already public: Cursor's apology and refunds (Jul 2025), Replit Agent 3's $1,000 weeks (Sep 2025), an $82,314 Gemini bill in 48 hours (Feb 2026). Yet OpenAI, Google Cloud, Vercel and Stripe's own docs all say balances and budgets are checked after the spend, and cards cannot go below 50 cents, so the missing primitive is authorization before spend.

---

## (c) Who feels this pain most, and who pays

**Ideal first customer.** A seed to Series B AI product that (1) sells prepaid credits, (2) runs long multi-step agent tasks whose cost is unknown when they start, (3) already bills through Stripe and has no billing team, and (4) sells outside its home country. That is the coding-agent and app-builder category (the Replit, Cursor and Manus pattern), plus agent platforms and API resellers. Every incident in section 1 below sits in this segment, and this is where credits are spreading fastest (fact 4). The fastest first design partners are AI startups already selling credits through Stripe, including teams in the room.

**Who pays: the AI vendor (the merchant), not the end user.** Reasons, with evidence:

- The vendor carries the overdraft. A negative prepaid balance is unsecured credit; OpenAI recovers it from the customer's next purchase (fact 2). A smaller vendor whose customer never returns writes it off (our inference).
- The vendor carries the refunds and churn after bill shock: Cursor refunded three weeks of surprise charges (fact 7).
- The vendor's margin is thin: AI product gross margins averaged about 45% in 2025 against 70–90% for mature SaaS, with inference around 23% of revenue at scaling AI B2B companies. [S] ICONIQ via SaaStr, 2026: https://saastr.com/the-builders-economy-10-metrics-from-iconiqs-newest-2026-state-of-ai-report and https://saastr.com/inference-costs-average-23-of-revenue-at-ai-b2b-companies-how-will-you-pay-for-it
- The vendor pays the card fees on every small top-up (section 4).

**Buyer:** founder or CTO at small companies; head of monetization, finance or billing engineering at larger ones. **Beneficiary:** the developer, or the finance owner who sets an agent's limit.

**Pricing anchor.** Stripe charges 0.7% of subscription volume for Billing, and for Metronome usage billing US$0.04 per 1,000 ingested events plus 0.8% of billing volume. [V] https://stripe.com/in/pricing (13 Dec 2026). A similar take rate on authorized volume is a defensible model: each $1B of usage flowing through tabs is roughly $5–8M of revenue (our arithmetic).

---

## (d) The opening incident (two sentences)

> In February 2026 a three-developer startup that paid Google about $180 a month had an API key stolen, and 48 hours later it owed $82,314.44. Nothing authorized that spend before it happened; on a tab with a $200 limit, the damage stops at $200.

Source: [V] The Register, 3 Mar 2026: https://www.theregister.com/2026/03/03/gemini_api_key_82314_dollar_charge/ · headline also at Tom's Hardware: https://www.tomshardware.com/tech-industry/artificial-intelligence/gemini-api-key-thief-racks-up-usd82-314-in-charges-in-just-two-days-victim-facing-bankruptcy-affected-devs-call-for-basic-guardrails-against-catastrophic-usage-anomalies

**Caveats for honesty on stage.** This was key theft, not an agent loop, so say "stolen key". The Register does not say whether the victim had alerts or caps set, so do not claim their alerts failed. Some early coverage described the victim differently (a solo developer); The Register's version is the one to cite. The second sentence is our product claim, not a sourced fact.

**Backup opener (pure agent story).** In September 2025 a Replit customer who had never spent more than $200 a month was charged about $1,000 in one week after the Agent 3 launch; nobody had approved that spend in advance. [V] https://www.theregister.com/2025/09/18/replit_agent3_pricing/

---

## (e) The cross-border angle

**Selling to global customers**

- Fees stack across borders. On a US Stripe account the standard 2.9% + 30 cents gains 1.5% for international cards and 1% when currency conversion is required, i.e. 5.4% + 30 cents. [S] https://stripe.com/pricing (also https://stripe.com/us/payments/pricing). On a $5 top-up that is 57 cents, 11.4%; on $20 it is 6.9% (our arithmetic, assuming both surcharges apply). Small frequent cross-border charges are the worst case; one larger prepaid top-up that is then metered in sub-cent steps is the best case.
- An Indian business selling abroad on Stripe pays 3% per successful charge when presenting in INR, or 4.3% when presenting a localized currency, plus 2% if conversion is required, so up to 6.3% (our arithmetic). When the charge is in INR, the buyer's own bank may add a conversion fee. [V] https://support.stripe.com/questions/additional-pricing-information-for-indian-cross-border-sellers
- Stripe's own guidance: charging in the customer's local currency can improve conversion and authorization rates and lower processing cost, and a charge in a foreign currency can make the customer's bank add an FX fee. [V] https://docs.stripe.com/currencies
- Build note, [S] only: Stripe's docs reportedly say Adaptive Pricing is not supported for Indian businesses. If the Stripe account is Indian, local-currency top-ups need manually defined multi-currency prices. Check https://docs.stripe.com/payments/checkout/present-local-currencies before the demo.

**Indian customers buying global AI products**

- RBI's e-mandate rules cover any off-session, merchant-initiated charge on an India-issued card, and Stripe states they apply to international (non-Indian) Stripe businesses as well. Requirements: mandate registration with additional authentication, pre-debit notice at least 24 hours ahead stating the exact amount, authentication on every charge above ₹15,000, a 26-hour wait before Stripe attempts the charge, and decline when no mandate exists. [V] https://docs.stripe.com/india-recurring-payments
- That is structurally hostile to usage billed in arrears: the amount varies every cycle, yet the notice must state it exactly a day ahead, and a heavy month above ₹15,000 (very roughly US$165–175; exchange rate not checked) needs the customer to authenticate again.
- Mandates can be unusable from the start. Stripe lists inactive reasons including `issuer_not_supported` and `currency_not_supported` (the issuer does not support e-mandates in that currency; Stripe's suggested fix is to retry in INR). A USD-priced AI subscription can therefore fail to get a mandate at all. [V] same page.
- Stripe does not support India e-mandates on PaymentIntents or SetupIntents, only on Subscriptions, and UPI does not support off-session payments above ₹15,000. [V] same page. So an off-session auto-recharge is not a workable design for Indian cards.
- **The implication for Tab.** A one-time top-up made on-session through Checkout is not an off-session charge, so it sits outside the mandate flow (our reading of the scope definition on that page). Tab's pause-at-limit, approve-or-top-up step is therefore the flow that works instantly for an Indian customer, where an automatic recharge would take 26 hours or be declined.
- RBI issued a consolidated Digital Payments – E-mandate Framework on 21 Apr 2026 that keeps the ₹15,000 threshold and explicitly covers cross-border recurring transactions. [S] RBI: https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13374 · Business Today, 21 Apr 2026: https://www.businesstoday.in/personal-finance/news/story/rbi-caps-recurring-payments-at-rs15000-without-otp-under-new-e-mandate-framework-526759-2026-04-21 · KPMG, Jun 2026: https://kpmg.com/in/en/insights/2026/06/reserve-bank-of-india-rbi-digital-payments-e-mandate-framework-2026.html (sources disagree on the higher limits for special categories; do not quote those).
- The largest AI vendor had to localize for India: OpenAI launched ChatGPT Go at ₹399 a month with INR pricing and UPI on 19 Aug 2025, in what coverage calls its second-largest market. [S] https://techcrunch.com/2025/08/18/openai-launches-a-sub-5-chatgpt-plan-in-india · https://www.business-standard.com/technology/tech-news/openai-launches-chatgpt-go-low-cost-plan-for-india-125081900119_1.html
- **Decline or failure rates: UNVERIFIED.** No source gave a number. Vendor pages say only that failures rose when the rules began and that payments without a mandate are declined. Do not quote a percentage.

**One-line version.** A tab turns many unpredictable cross-border micro-charges into one on-session payment in the customer's own currency: the fixed fee and FX are paid once, no recurring mandate is needed, and the sub-cent metering happens against credits rather than against a card.

---

# Evidence base

## 1. Documented incidents

| # | What happened | Amount and date | Source | Tag |
|---|---|---|---|---|
| 1 | Stolen Google Cloud API key used for Gemini (mainly Gemini 3 Pro image and text); three-developer startup in Mexico; normal bill about $180 a month; Google cited shared responsibility | $82,314.44 in about 48 hours, 11–12 Feb 2026 | The Register, 3 Mar 2026: https://www.theregister.com/2026/03/03/gemini_api_key_82314_dollar_charge/ | [V] |
| 2 | Replit Agent 3 under effort-based pricing (pricing introduced Jun 2025, Agent 3 launched 10 Sep 2025) | About $1,000 in one week versus $180–200 a month before; another user $70 in one night; one prompt $20 | The Register, 18 Sep 2025: https://www.theregister.com/2025/09/18/replit_agent3_pricing/ | [V] |
| 3 | Cursor Pro moved from request limits to $20 of included usage; users hit unexpected overage charges; company apologised and refunded | Change 16 Jun 2025; apology 4 Jul 2025; refunds for 16 Jun–4 Jul | https://cursor.com/blog/june-2025-pricing | [V] |
| 4 | OpenAI API user reports prepaid balance falling to about -$459 after cutoff did not trigger | Forum thread, date not checked | https://community.openai.com/t/negative-credit-balance-not-api-usage-not-key-leaks/1382905 | [S], single user report |
| 5 | Anthropic API user reports prepaid balance at -$47.18 despite a $20 spend limit; issue reportedly closed as not planned | Date not checked | https://claudeissues.com/issue/92642-bug-prepaid-api-balance-went-negative-47-18-past-a-20-spend-limit-support-confir | [S], single user report, treat as UNVERIFIED |
| 6 | Manus: credits are consumed as the agent works and cannot be restored; refunds apply to incomplete runs that were not caused by hitting a limit. A review reports users seeing tasks stop mid-run when credits ran out, leaving unfinished output | Policy page and 2026 review | https://help.manus.im/en/articles/12992237-how-does-our-ai-agent-s-credit-refund-policy-work · https://eesel.ai/blog/manus-ai-pricing | [S], secondary |
| 7 | Multi-agent loop said to have run 11 days and cost $47,000 (Nov 2025) | $47,000 | https://techstartups.com/2025/11/14/ai-agents-horror-stories-how-a-47000-failure-exposed-the-hype-and-hidden-risks-of-multi-agent-systems/ | **UNVERIFIED**: no primary source; retellings conflict (two versus four agents, 11 days versus four weeks) |

Mid-run cutoffs are documented mainly at the policy level: OpenAI and Anthropic both return a billing error once a prepaid balance is exhausted [S], so a task in flight simply fails. I found no single dated, quantified cutoff incident; do not invent one.

## 2. Vendor admissions

| Vendor | What their own docs say (paraphrased unless quoted) | Source | Tag |
|---|---|---|---|
| OpenAI | Access may not stop immediately when credits run out; usage in that window can appear as a negative balance, deducted from the next purchase. "Do not rely on the prepaid balance as an instantaneous spending cutoff." Minimum purchase $5; purchased credits expire after one year | https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-billing | [V] |
| Stripe Billing (credits) | Credits apply to invoices only at finalization; credits shown on preview or draft invoices can change; billing thresholds can trigger later than expected when credits apply to several preview invoices; credit grants cannot be applied to one-off invoices outside a subscription | https://docs.stripe.com/billing/subscriptions/usage-based/billing-credits | [V] |
| Stripe Billing (meters) | Meter events are processed asynchronously, so aggregated usage and upcoming invoices might not immediately reflect recent events; limit of one concurrent call per customer per meter | https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api | [V] |
| Google Cloud | An alerts-only budget does not automatically cap usage or spending; there is a delay between using resources and the cost reaching Cloud Billing; first notifications can take several hours | https://docs.cloud.google.com/billing/docs/how-to/budgets | [V] |
| Google Cloud | Newer spend-cap budgets can pause usage, but only for specific API-based services, one project and one service per cap, based on estimated costs (reported as Preview) | https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps | [S] |
| Vercel | A budget does not stop usage on its own; spend is checked every few minutes, so notifications and pausing can lag by several minutes; Spend Management cannot block AI Gateway requests (separate AI Gateway budgets do that) | https://vercel.com/docs/spend-management (updated 18 Sep 2026) | [V] |
| Anthropic | No official statement found on whether a prepaid balance can go negative | n/a | UNVERIFIED |

Framing for the Stripe judge: this is by design, not a defect. Billing is a system of record for invoicing. Tab adds the authorization step in front of it and is built on Billing and Checkout.

## 3. Adoption numbers

- **Credits:** 79 of 500 companies in the PricingSaaS 500 Index offer a credit model, up from 35 at end of 2024 (+126%). The same index logged more than 1,800 pricing changes in 2025, about 3.6 per company. [V] 7 Jan 2026: https://www.growthunhinged.com/p/2025-state-of-saas-pricing-changes (the same article predicts a swing back toward simplicity and predictability in 2026, which supports a product that makes usage pricing predictable).
- **Seats down, hybrid up:** seat-based pricing fell from 21% to 15% of companies in twelve months while hybrid rose from 27% to 41%. [S] Kyle Poyar's 2025 monetization report as cited by HubSpot: https://blog.hubspot.com/website/why-ai-usage-based-pricing (primary not opened).
- **Margin pressure:** average AI product gross margin about 41% in 2024, 45% in 2025, 52–53% projected for 2026; inference about 23% of revenue at scaling-stage AI B2B companies. [S] ICONIQ, Jan 2026 snapshot: https://iconiq.com/growth/insights/state-of-ai-bi-annual-snapshot and SaaStr coverage linked in (c). Survey-based and self-reported.
- **Stripe's own scale:** businesses on Stripe processed $1.9 trillion in 2025 (+34%), and the Revenue suite (Billing, Invoicing, Tax) is on track for a $1B annual run rate. [S] https://stripe.com/newsroom/news/stripe-2025-update and https://stripe.com/annual-updates/2025 (publication date not confirmed).
- **Agent spend forecasts:** Gartner, 90% of B2B buying agent-intermediated and more than $15 trillion by 2028 [S] (URL in fact 9). McKinsey, $3–5 trillion of global commerce orchestrated by agents by 2030, up to $1 trillion in US B2C retail [S] (URL in fact 15). Both describe spend mediated by agents, not a billing-software market; do not present them as TAM.

## 4. Card economics

**Why a sub-cent charge is impossible on cards** (all [V], https://docs.stripe.com/currencies):

1. API amounts are integers in the currency's minor unit, so nothing smaller than one cent can be expressed.
2. Stripe enforces a minimum charge so that its fee does not exceed the charge; the minimum depends on settlement currency: 0.50 USD, 0.50 EUR, 0.30 GBP, 0.50 INR, 0.50 SGD, 0.50 AUD, 50 JPY, 2.00 AED.
3. Even Stripe's agent-payments product keeps the card floor at US$0.50 and offers sub-cent increments only inside stablecoin sessions that settle at 0.01 USDC or more. Stablecoin acceptance is available in US states other than New York and on request elsewhere. [V] https://docs.stripe.com/payments/machine

Talking point: Stripe's own answer to sub-cent agent payments is a session that accumulates work and then settles. That is a tab. Tab brings the same shape to prepaid credits and local-currency cards, with no stablecoin required.

**Fee schedules**

| Account | Domestic cards | International cards | Currency conversion | Source | Tag |
|---|---|---|---|---|---|
| Stripe US | 2.9% + 30 cents | +1.5% | +1% if required | https://stripe.com/pricing | [S] (direct fetch geo-redirected to India) |
| Stripe India | 2% (cards issued in India) | 3% (cards issued outside India) | not listed on the page | https://stripe.com/in/pricing | [V] |
| Stripe India, cross-border sellers | n/a | 3% with INR presentment; 4.3% with localized presentment | +2% if required | https://support.stripe.com/questions/additional-pricing-information-for-indian-cross-border-sellers | [V] |

No fixed per-transaction fee is listed on the India pricing page.

**What the US fixed fee does to small charges** (our arithmetic)

| Charge | Domestic fee (2.9% + $0.30) | Share | International + conversion (5.4% + $0.30) | Share |
|---|---|---|---|---|
| $0.50 | $0.31 | 62.9% | $0.33 | 65.4% |
| $1 | $0.33 | 32.9% | $0.35 | 35.4% |
| $5 | $0.45 | 8.9% | $0.57 | 11.4% |
| $10 | $0.59 | 5.9% | $0.84 | 8.4% |
| $20 | $0.88 | 4.4% | $1.38 | 6.9% |
| $50 | $1.75 | 3.5% | $3.00 | 6.0% |

The 30-cent fixed fee alone is 150 times an illustrative $0.002 call.

**RBI e-mandate friction:** see section (e). Hard numbers available: 24-hour notice, 26-hour wait, ₹15,000 threshold. Decline rates: UNVERIFIED, none found.

## 5. Market size and comparables

| Company | What | Numbers | Source | Tag |
|---|---|---|---|---|
| Metronome (acquired by Stripe) | Usage-based billing; powers OpenAI, Anthropic, NVIDIA | Closed 14 Jan 2026; price undisclosed; about $1B reported; last private valuation $470M | https://stripe.com/newsroom/news/stripe-completes-metronome-acquisition · https://www.upstartsmedia.com/p/scoop-stripe-pays-1-billion-for-metronome (3 Dec 2025) | [V] close; [S] price |
| Orb | Usage-based billing | $25M Series B led by Mayfield, 17 Sep 2024; about $44M total; valuation not found | https://techcrunch.com/2024/09/17/orb-builds-billing-infrastructure-so-businesses-dont-have-to/ | [S] |
| Lago | Open-source metering and billing | $22M total ($15M Series A led by FirstMark, $7M seed led by SignalFire), 2024 | https://getlago.com/blog/lago-raises-22-millions | [S] |
| Paid | Billing for AI agents (results-based) | $21.6M seed led by Lightspeed, 28 Sep 2025; €10M pre-seed Mar 2025; about $33.3M total; valuation not confirmed | https://techcrunch.com/2025/09/28/paid-the-ai-agent-results-based-billing-startup-from-manny-medina-raises-huge-21m-seed | [S] |
| Skyfire | Payment network for AI agents | $9.5M total (Coinbase Ventures, a16z CSX), Oct 2024 | https://www.theblock.co/post/322742/coinbase-ventures-and-a16zs-csx-bring-skyfires-total-funding-raised-to-9-5-million | [S] |

Why Stripe said it bought Metronome [V]: Collison framed metering and billing as the interface between product and business, and usage-based models as the defining shift of the next decade; Stripe plans to integrate Metronome with Stripe Billing.

**Analyst market sizes (they disagree, so cite one and name it)**

- Grand View Research: subscription billing management market to reach $17.95B by 2030, 16.9% CAGR 2025–2030. [V] press release, Nov 2024: https://www.grandviewresearch.com/press-release/global-subscription-billing-management-market · 2024 base about $7.2B [S]: https://www.grandviewresearch.com/industry-analysis/subscription-billing-management-market-report
- Mordor Intelligence: subscription management software $4.32B in 2025, 18.83% CAGR to 2031, with the usage-based segment growing fastest at 24.73%. [S] https://www.mordorintelligence.com/industry-reports/subscription-management-software-market
- 360iResearch: usage-based billing software $6.40B in 2024 to $9.89B by 2030. [S] via https://giiresearch.com/report/ires1676753-usage-based-billing-software-market-by-billing.html

**The one defensible market-size sentence**

> Billing software is already a roughly $7 billion market growing about 17% a year toward $18 billion by 2030 (Grand View Research), and Stripe has just paid a reported $1 billion for a single usage-billing company inside it; Tab sells the authorization layer that market does not yet have.

If challenged on the base figure, fall back to: analysts put it between $4 billion and $10 billion today, and all of them have the usage-based segment growing fastest.

---

# Do not say on stage

- The $47,000 runaway agent loop. No primary source; versions conflict.
- Any decline-rate percentage for Indian cards under e-mandate rules. None found.
- "Stripe paid $1 billion." Say reported; Stripe disclosed no price.
- That the Gemini victim's alerts failed, or that it was an agent. It was a stolen key and the source is silent on alerts.
- That Stripe cannot do real-time balances. Search results indicate Stripe has an advanced usage-based billing preview with real-time credit burndown [S], and Metronome is now Stripe's. Position Tab as the authorize, pause and release layer on top of Billing.
- AI gross-margin figures as audited fact. They are survey data seen only through secondary coverage.
- Gartner's $15 trillion or McKinsey's $3–5 trillion as market size for Tab.

# Likely judge pushback

1. **"Doesn't Stripe or Metronome already do this?"** Billing credits apply at invoice finalization and meters are asynchronous [V]. Real-time burndown is reportedly in preview [S]. None of it offers a per-task hold, a pause with approval at the limit, and release of the unused remainder. Tab is built on Billing and Checkout, so it adds volume to Stripe. Check Metronome's docs for real-time alerts and threshold recharge before Q&A (not checked here).
2. **"Why not MPP or x402?"** Cards there still have a $0.50 floor; sub-cent needs stablecoin sessions; stablecoin acceptance is US-first [V]. Customers holding prepaid credits and local-currency cards need the fiat equivalent.
3. **"Vendors are adding hard caps."** Google's spend caps and Vercel's AI Gateway budgets confirm the need, but each covers one vendor. Tab is the vendor-neutral version for the long tail that sells through Stripe.
4. **"The $82K case was theft."** Yes. The point is that nothing sat between a credential and an unlimited meter, which is exactly the position an agent with an API key is in.
