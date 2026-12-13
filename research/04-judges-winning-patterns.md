# 04 · Judges, past winners and what wins this room

Make it Count · Bengaluru (Stripe × The Product Folks), 13 Dec 2026. Written during the build.

## Read this first: how far to trust this file

- The Firecrawl helper failed (no key found) and direct page fetches were blocked in this environment. **Everything below comes from web-search result summaries, not from pages I opened.** Nothing here is a verbatim-checked quote.
- The search tool is US-only and indexes LinkedIn and X posts poorly. Not finding a winners post does not mean none exists.
- **UNVERIFIED** marks anything I could not confirm. Lines marked *Judgement* are my reasoning, not sourced facts.
- Stripe product details (manual capture, billing credits, alerts, fees) are from my working knowledge of Stripe docs, not re-checked today. Confirm against the docs before saying them to a Stripe employee.

---

## (a) Past winners of Make it Count

**None could be found.** Four differently worded searches returned no winner names, no project names and no organiser or judge recap for any city.

What does exist:

| Edition | What is confirmed | Source |
|---|---|---|
| Chennai | Listed as "Make it count, Stripe x The Product Folks, Chennai", Sat 5 Dec 2026, 3:30 to 7:30 pm, free, hosted by The Product Folks, framed as hands-on building with Stripe's APIs. Has a "Competition" section that the snippet cut off. | https://www.startupgrantsindia.com/events/make-it-count-stripe-x-the-product-folks-chennai |
| Delhi NCR | Nothing found beyond your own brief. | none |
| Earlier years | Nothing found. The series looks new (Dec 2026). UNVERIFIED. | none |

Two things follow:

1. **Ask in the room.** A Product Folks organiser or any mentor can tell you in 30 seconds what won Chennai eight days ago. That beats anything search can return today.
2. *Judgement:* Chennai ran a four-hour window, Bengaluru about three and a quarter. Judges are calibrated to one narrow flow that works, not a broad product.

---

## (b) Judge-by-judge

### Manish Shah, Stripe

- **Found:** A LinkedIn profile (handle `mshah`) in Bengaluru with Stripe as the first experience entry: https://in.linkedin.com/in/mshah. A recruiting aggregator lists "Engineering Manager, India" at Stripe since 2021, earlier Intuit and GROMOR Finance: https://weekday.works/people/manish-shah-mshah. **Title UNVERIFIED** (aggregator only).
- **Do not confuse with** Manish Maheshwari, Stripe's India head (appointed April 2026 as Head of Revenue and Growth, focus on global-first and AI-native businesses): https://www.exchange4media.com/digital-news/stripe-appoints-manish-maheshwari-to-lead-revenue-and-growth-in-india-153659.html and https://www.whalesbook.com/news/English/tech/Stripe-Taps-India-Growth-Head-to-Power-Global-Revenue-for-AI-Firms/69d778a1e1f61dfbf5122bce
- **What Stripe India says publicly:** Indian founders can build for global markets from day one; AI cuts the cost of starting to sell abroad (Maheshwari's phrase at TechSparks 2026 was a "minimum viable company"); payments infrastructure, localisation and AI are the enablers. https://yourstory.com/2026/10/indian-founders-can-think-global-and-go-global-on-day-one-says-stripe-india-chief
- **What Stripe is shipping:** Sessions 2026 was framed as economic infrastructure for AI: Metronome for AI usage billing, streaming payments (Metronome metering plus stablecoin micropayments on Tempo), agents paying through Link, the Agentic Commerce Suite. https://stripe.com/en-ca/newsroom/news/sessions-2026 and https://www.forrester.com/blogs/stripe-sessions-2026-stripe-is-rearchitecting-payments-for-an-agentic-ai-economy/
- **Most likely question:** "What does Tab add over what Stripe already ships: manual-capture PaymentIntents, billing credits, usage alerts, Metronome?"
- **Answer angle:** Name each and say what it lacks.
  - Manual capture is a real card hold: 50-cent floor, a card fee per tab, a hold that expires in days. Tab applies the same semantics to prepaid credits, so a tab can be five cents and one top-up funds hundreds of tabs.
  - Meters record usage after it happens. Credits net off at invoice time. Alerts notify after a threshold is crossed. None of them reserves funds before work starts.
  - Tab is the reservation layer on top: hold, meter, capture, release. It complements Metronome and meters; it does not replace them.
  - Then show the Stripe objects, by name, in the Dashboard.

### Abhiram Tarimala, Lightspeed

- **Found:** On Lightspeed's India team page; partners with early-stage enterprise SaaS and AI companies; previously built and scaled products at Flipkart. https://lsvp.com/team-member/abhiram-tarimala/ . A third-party directory lists him as a VC Associate, seed to Series B (approximate): https://www.evalyze.ai/investors/abhiram-tarimala
- **Firm context:** Lightspeed has published an India-going-global thesis: https://lsvp.com/stories/lightspeeds-bet-on-india-going-global/ (title seen, article not read).
- **Most likely question:** "Is this a feature of Stripe or Metronome, or a company? Who is customer number one and why wouldn't they build it themselves?"
- **Answer angle:** Customer one is an AI-native startup selling abroad on prepaid credits, where overdraw and mid-task cut-offs are support tickets and lost revenue today. Everyone hand-rolls this ledger badly. Tab is a thin layer over Stripe, so adoption is hours, not a migration. Expansion path: agent spend controls across vendors. As an ex-product person he will also judge the buyer's pause-and-approve experience, so make that screen clean.

### Sonal Saldanha, 3one4 Capital

- **Found:** Bengaluru-based investor at 3one4 Capital. Title varies by source: Vice President since 2021 (https://marketscreener.com/insider/SONAL-SALDANHA-A349XF), Principal elsewhere (https://www.roundfunded.com/en/investor/sonal-saldanha). Earlier Entrepreneur in Residence at 3one4; credited on Exponent Energy, Wint Wealth, Fego, Everstage and Growfin (https://startupintros.com/people/sonal-saldanha). Directories list fintech and AI among her focus areas, at seed and Series A (https://shizune.co/investors/profile/sonal-saldanhab). **Current title UNVERIFIED.**
- **What she says she looks for:** A 2023 podcast episode on the five questions an investor is trying to answer. Show notes say the questions change by stage (product risk, then market risk, then scaling risk) and that generative-AI value sits in end applications. https://pronojits.substack.com/p/dtm-e52-investors-five-key-questions (show notes only; I could not retrieve the five questions themselves).
- **Most likely question:** "Which risk have you actually removed today, and who pays you: the AI company or its customer?"
- **Answer angle:** Product risk is what the demo removes: hold, meter, pause, capture and release run on real Stripe test-mode objects. The AI company pays, as a platform fee or basis points on captured volume, never per micro-event. Tab is infrastructure that lets end applications price by usage safely. Everstage and Growfin are finance-operations software, so she will follow billing-ledger detail.

### Maduri Asokan, Raise

- **Found: nothing.** Three searches under "Maduri" and "Madhuri" returned no public profile. **Entire profile UNVERIFIED.** Check her lanyard or LinkedIn in the room.
- **If "Raise" is Raise Financial Services** (parent of the trading platform Dhan; Mumbai; unicorn after a $120M Series B in Oct 2025: https://yourstory.com/2025/10/dhan-joins-unicorn-club-as-parent-firm-raises-120m-from-hornbill-mufg), this is an inference, not a fact. Side note: 3one4 was an investor in that company (https://india.entrepreneur.com/?p=92529).
- **Most likely question (conditional on that guess):** "What happens when usage events race the limit? Can the hold be overdrawn, and how do you reconcile?"
- **Answer angle:** *Judgement:* a broker blocks margin before an order and releases what is unused. Tab is that model for usage. The check and the decrement are one atomic step on our ledger before work starts; meter events carry idempotency keys; close reconciles hold against captured. Stripe stays the system of record for money.

### Mentors (they shortlist)

| Mentor | Found | Source | Status |
|---|---|---|---|
| Siddharth Arora, Coursera | Product leader at Coursera. Posts about a pilot AI tool for learning-and-development leaders who must prove ROI, and about hiring a product leader for checkout and payments for a global audience. | https://in.linkedin.com/in/arorasaka | Role detail from snippets |
| Gourab Baksi, Truecaller | Aggregator lists Head of Product, Truecaller for Business (also "Senior Director, Product & Technology"); earlier Nutanix, VMware, Hubilo. | https://weekday.works/people/gourab-baksi-gourab-baksi | UNVERIFIED |
| Pooja Narain, Salesloft | No source links her to Salesloft. A person of this name is listed as Senior Director, Product Management, AI Cloud at Salesforce (agents, Copilot, bots), earlier pricing and packaging at Desigual, and Accenture. | https://www.salesforce.com/blog/author/pooja-narain/ and https://productschool.com/instructor/pooja-narain | Salesloft link UNVERIFIED; may be a recent move or a different person |

*Judgement:* all three sell software to businesses. Arora is closest to global checkout. If the Narain profile is the right person, she has shipped AI agents and done pricing and packaging, which is exactly Tab's problem space.

---

## Other payments and agent-payments hackathons, 2025 to 2026

No winners list for a Stripe-run hackathon was found. Agent-payments events that did publish results:

| Event | What won | Source |
|---|---|---|
| Coinbase Agents in Action (results Jul 2025) | Winners included decentralised payroll, protocol fee routers and pay-per-use marketplaces. | https://www-marketing.coinbase.com/developer-platform/discover/launches/agents-in-action-winners |
| Algorand Agentic Commerce x402, Berlin (Jun 2026) | Infrastructure track: Liminal x402, routing an agent to a provider it can trust. New projects: AlgoEUPay, euro checkout from QR scan to instant bank settlement. | https://algorand.co/blog/agentic-commerce-x402-hackathon-berlin-recap |
| BSV AgenticPay (May 2026) | Grand prize: Dolphin Sense, an autonomous newsroom where agents negotiate and settle by micropayment. | https://tools.prnewswire.com/en-us/live/20823/release/20260505EN51338 |
| EasyA at Consensus Miami 2026 | Coinbase/AWS track first place: a dairy-prices API sold per call. | https://www.kucoin.com/news/flash/ai-agents-drive-startup-surge-at-consensus-miami-easya-hackathon |
| Mastercard agentic challenge (2026) | Framed around building trust in machine-driven commerce. Winner name not captured. | https://www.mastercard.com/global/en/news-and-trends/stories/2026/36-hours-to-build-trust-in-machine-driven-commerce.html |
| Solana x402 hackathon (late 2025) | Brief asked for agents paying within delegated limits. Winners not captured. | https://solana.com/x402/hackathon |

**Patterns** (*Judgement*, drawn from the table):

1. **Trust and limits are the rewarded theme**, not the payment itself. Three of six events put it in the brief or the winning entry.
2. **Winners are narrow and named**: a dairy-price API, a newsroom, payroll. Not "a platform".
3. **Money visibly settles in the demo**, end to end.
4. **Pay-per-use for agents is crowded.** That is not where Tab's originality lies. The hold and the release are.
5. Infrastructure winners are **one primitive with a one-line description**.

---

## (c) 10 rules to win this room

1. **The shortlist is the real gate.** Product mentors and the Stripe team pick six. Write the submission for a product manager: problem, user, what works, Stripe usage, in the first four lines.
2. **Map all five criteria in their own words.** Five lines in the submission and on the closing slide: Depth of Stripe usage, Working demo, Originality, Real-world applicability, Cross-border focus. No weights are published, so leave none blank.
3. **Show cross-border; do not claim it.** The demo buyer sits outside India and tops up in their own currency through Checkout. This is Stripe India's own public message (global from day one).
4. **Depth means correct Billing primitives, shown live.** Put the Stripe Dashboard on screen and name the objects: Checkout Session, meter events, credit grant, invoice, webhook. Not a logo slide.
5. **Pre-empt "Stripe already does this"** in one sentence before the Stripe judge asks: meters record after the fact, alerts notify after the fact, card holds cannot go below 50 cents. Tab reserves first.
6. **One narrow flow on real test-mode objects.** No mocked numbers. Say out loud what is real and what is stubbed; a Stripe engineer will spot a fake.
7. **Declare the track in sentence one.** Usage-Based is primary, Micro-Transactions secondary, and cross-border is covered as a criterion.
8. **Lead with the hold and the release, not "agent payments".** Agent pay-per-use is the most common entry at every 2025 to 2026 payments hackathon. Authorization for usage is the original part.
9. **Give the investors one number.** 600 events at $0.004 is $2.40 of work. As card charges that is $180 in fixed fees, if the 50-cent floor even allowed it. As one $10 top-up it is one fee. (US list pricing; check your account's rates.)
10. **Get a mentor to see the pause moment before 2:00 PM**, rehearse to 2:45, and keep a screen recording ready. Six teams demo back to back; the one with a repeatable sentence gets discussed.

---

## (d) Three-minute demo arc

Setup before you start: customer created, agent ready, Stripe Dashboard open beside the product, phone on a hotspot, recording on standby.

| Time | Beat | On screen |
|---|---|---|
| 0:00 to 0:20 | **Problem, with one number.** "This agent task costs four-tenths of a cent. A card cannot charge under 50 cents and keeps 30. So everyone sells credits, and usage billing only learns what was spent after it is spent." | One slide, or just say it |
| 0:20 to 0:45 | **Open a tab.** A customer in Berlin gives their agent a 2-euro tab. Top-up through Stripe Checkout in euros. The hold appears. | Product left, Checkout in EUR |
| 0:45 to 1:30 | **Agent works.** Counter climbs in sub-cent steps. Meter events land in Stripe as it runs. | Product left, Stripe Dashboard right |
| 1:30 to 2:05 | **Wow: the limit.** The task pauses, it does not die. Customer gets "Approve 1 euro more?" A judge taps Approve. The task resumes exactly where it stopped. | Pause state, approve prompt, resume |
| 2:05 to 2:30 | **Close the tab.** "Used 2.37 of 3.00. Charged 2.37. Released 0.63." Show the same figures in Stripe. | Close screen plus Stripe credit balance and invoice |
| 2:30 to 2:50 | **Why now, for whom.** AI startups selling worldwide from day one. Stripe built the meter; this is the authorization. Fee number from rule 9. | Rubric map slide |
| 2:50 to 3:00 | **Close.** "Don't give your agent a credit card. Open it a tab." | Tagline |

- **Single wow moment:** the task pausing at the limit and resuming on one tap. Everything before it sets it up; everything after is proof. If only one thing works on stage, make it this.
- **Sentence judges should repeat:** "It's auth-and-capture for usage: the agent pauses at the limit instead of overdrawing."

**What makes a payments-infrastructure demo land with investors plus a Stripe person** (*Judgement*):

- Start with the buyer's experience, then reveal the infrastructure. Investors follow the person; the Stripe judge watches the objects.
- Show the status-quo failure for five seconds (overdraw or cut-off) so the fix has contrast.
- Say each Stripe object name once, in passing, for the Stripe judge.
- Let a judge press the button. Involvement is remembered.
- No architecture diagram unless asked. Keep it as a backup slide for Q&A.
- Pre-seed everything. Typing on stage is dead time.

**Five questions to rehearse:** (1) Doesn't Stripe or Metronome do this? (2) Why not a manual-capture PaymentIntent? (3) Who pays and how much? (4) What happens when two agents hit the limit together? (5) Where exactly is the cross-border part?

---

## (e) What the shortlisting mentors respond to in writing

They are product people who sell to businesses. They will skim many submissions fast. *Judgement* throughout.

1. **Demo link and a 60-second clip at the very top.** If they can watch the pause-and-approve moment without running anything, you are ahead of most entries.
2. **A named user and a named pain in line one.** "An AI company selling prepaid credits abroad: balances overdraw, bills surprise, tasks get cut off."
3. **Plain language.** One clause to explain "hold" the first time. A product manager should not need payments vocabulary to get it.
4. **What works versus what is stubbed**, as two short lists. Honesty reads as competence.
5. **The rubric map** (rule 2), five lines.
6. **Stripe usage as a list of objects with a Dashboard screenshot**, so the Stripe reviewer can score depth at a glance.
7. **Who pays and why**, in one sentence. Arora works near global checkout and ROI proof; Baksi's listed background is business software; the Narain profile found has pricing-and-packaging experience. All three will look for a buyer.
8. **Track named up front**; the tagline last.

Suggested skeleton, about 200 words: title and one-liner · demo link and clip · problem with one number · how it works in three steps · what is working · Stripe objects used · cross-border · what is next.

---

## Sources

- Chennai listing: https://www.startupgrantsindia.com/events/make-it-count-stripe-x-the-product-folks-chennai
- Manish Shah: https://in.linkedin.com/in/mshah · https://weekday.works/people/manish-shah-mshah
- Stripe India: https://yourstory.com/2026/10/indian-founders-can-think-global-and-go-global-on-day-one-says-stripe-india-chief · https://yourstory.com/2026/11/from-early-traction-to-global-scale-how-ai-is-rewriting-the-cross-border-playbook-for-indian-startups · https://www.exchange4media.com/digital-news/stripe-appoints-manish-maheshwari-to-lead-revenue-and-growth-in-india-153659.html
- Stripe Sessions 2026: https://stripe.com/en-ca/newsroom/news/sessions-2026 · https://www.forrester.com/blogs/stripe-sessions-2026-stripe-is-rearchitecting-payments-for-an-agentic-ai-economy/
- Abhiram Tarimala: https://lsvp.com/team-member/abhiram-tarimala/ · https://www.evalyze.ai/investors/abhiram-tarimala
- Sonal Saldanha: https://startupintros.com/people/sonal-saldanha · https://marketscreener.com/insider/SONAL-SALDANHA-A349XF · https://www.roundfunded.com/en/investor/sonal-saldanha · https://pronojits.substack.com/p/dtm-e52-investors-five-key-questions
- Raise Financial Services (link to the judge UNVERIFIED): https://yourstory.com/2025/10/dhan-joins-unicorn-club-as-parent-firm-raises-120m-from-hornbill-mufg
- Mentors: https://in.linkedin.com/in/arorasaka · https://weekday.works/people/gourab-baksi-gourab-baksi · https://www.salesforce.com/blog/author/pooja-narain/ · https://productschool.com/instructor/pooja-narain
- Other hackathons: links in the table above.
