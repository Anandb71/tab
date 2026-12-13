# Presenting Solistair: what you need to know, in plain words

Got one minute? Read the first section. Got ten? Read the whole page.
(Older files call the product "Tab". Same thing. The site says Solistair.)

## 1. The one-minute version

**The line to end on:** "Don't give your agent a credit card. Open it a tab."

**The problem.** AI companies charge tiny amounts for each piece of work, often less than one cent. A card cannot be charged that little (the smallest card payment is about 50 cents). So customers pay in advance, and that balance is used up as work gets done. The trouble: the billing system only counts the work *after* it is done, and it counts with a delay. Nothing can say "stop" in time. Jobs overspend and customers get bills they did not expect.

**What we built.** A bar tab for AI work.

1. The customer pays in advance, once.
2. For each job they open a tab and set a limit: "this job may spend at most $3."
3. Before any piece of work starts, its full cost is set aside from the tab.
4. If it does not fit under the limit, it is refused *before* it starts, and the customer is asked.
5. The customer approves, and exactly that piece of work carries on. No new payment.
6. At the end they are billed only for what was used. The rest goes back to their balance.

**The idea in one sentence.** "I paid $5" is not the same as "I allow $5 to be spent on this job." Billing tools record payment. We add permission.

**What is real.** A live site, a live server, real Stripe records, real AI translations. It runs in Stripe's practice mode, so no real money moves (that is the event's rule). The customers are made up.

## 2. The picture to keep in your head

**A bar tab.** You tell the bartender: "Start a tab, stop me at ₹2,000." Every round goes on the tab. Near the limit you get a warning (*last call*). At the limit the bartender does not pour: you are *cut off* until you say "okay, one more round." When you leave, you pay for what you drank (*the check*).

**A hotel.** At check-in the hotel blocks an amount on your card. At check-out it charges only what you spent and lets the rest go. Card payments have worked this way for decades. Billing for AI usage does not. We bring that step to it.

**Why two jobs at once is the hard part.** Picture two people taking money from the same account at two ATMs in the same second. Each machine checks the balance, each sees enough, both pay out. AI "agents" (software that does tasks and spends for a customer) start many jobs in the same second, so this happens all the time. Our record book lets only one of them through at a time. The second one sees that the money is already set aside and is refused.

## 3. Who is who in the demo

- **Solistair** is us: the layer that gives permission before work starts.
- **Lipi** is a made-up AI studio in Bengaluru. It translates product listings for online shops and charges half a US cent per listing. Lipi is the *seller*. In real life, sellers like Lipi would be our customers.
- **Juniper & Vine Skincare** is a made-up skincare brand in Austin, USA. It is the *buyer* and pays in US dollars. (Two more buyers exist: one in London paying in pounds, one in Singapore paying in Singapore dollars.)
- **The agent** is the software that orders work for the buyer. In the demo, your clicks play the agent.
- **Stripe** is the payments company, and the host of this event. It takes the card payment, counts the usage and makes the bill.

## 4. The numbers (all of them are small)

- **Half a cent** ($0.005): the price to translate one product listing.
- **$2.00**: one *round*, which is one language for the whole catalog of 400 listings.
- **$5.00**: the *pack*. Paid once by card. Enough for 1,000 listings.
- **$3.00**: the tab's limit in the demo. Enough for one round, not for two.
- **$4.00**: what two rounds cost. That is $1.00 more than the limit, which is the whole point of the demo.
- **80%**: where *last call* (the warning) appears.
- **30 to 70 seconds**: how far behind Stripe's usage counter ran when we measured it today, 69 times.

## 5. The demo, step by step

Button names on the site may change a little (your teammate is still polishing). The order of steps does not.

1. **Pick the buyer.** Choose Juniper & Vine Skincare and continue. *What it means:* a new customer now exists in Stripe.
2. **Pay for the pack ($5.00).** You land on Stripe's own payment page. Card number **4242 4242 4242 4242**, any future date, any three digits. If a "3D Secure" test page appears, press **Complete**. You come back to our site and the balance shows $5.00. *Point at:* the line marked **Webhook** in the activity list. That is Stripe telling our server "the payment went through", and that message is what added the credits.
3. **Run the comparison ("Without a tab").** It shows the same job with no tab: both languages start, $4.00 is spent on a $3.00 budget, $1.00 over. This part is a simulation and the screen says so.
4. **Open a tab at $3.00.** *What it means:* $3.00 of the $5.00 is now held for this job. The other $2.00 stays outside the tab.
5. **Order two rounds: Spanish and French.** Spanish starts and the bar fills in about 6 seconds, with real translations appearing. French is **cut off**: it needs $2.00 and only $1.00 of room is left. Nothing was spent on French.
6. **Approve.** Two choices are offered: the exact limit needed ($4.00) or one with a little spare room ($4.50). Press **Approve** on the $4.00 one. Or let a judge scan the QR code and approve on their phone. No card is charged again: it uses the $2.00 that was outside the tab. French starts and finishes.
7. **Close out.** The screen says "Settling on Stripe" for up to a minute. Stripe is adding up the usage. *Say:* "This wait is Stripe's counter catching up. That delay is why Stripe alone cannot stop overspending."
8. **The check.** $4.00 used, **$0.00 due by card**, because it was paid from the credits bought at the start. A receipt lists each round. **Hosted invoice** opens Stripe's own bill, showing the usage and the credits. $1.00 is left for the next job.

The "On Stripe" links on the page open the real records in Stripe's dashboard (customer, credits, usage counter, subscription, invoice). They only open in a browser that is signed in to our Stripe account.

## 6. How we use Stripe (one judge is from Stripe and scores this)

Six Stripe tools, working as one flow:

1. **Checkout**: Stripe's ready-made payment page. The buyer pays for the pack there, in their own currency.
2. **Webhooks**: messages Stripe sends to our server when something happens. "Payment succeeded" is what adds the credits, and you can watch it arrive on the page.
3. **Credit grants**: Stripe's record of money paid in advance. This is where the buyer's balance lives.
4. **Meters and metered prices**: Stripe's usage counter, and a price per unit. Ours counts listings at half a cent each, in three currencies.
5. **Subscriptions**: Stripe's link between a customer and a price. We open one for every tab, so every job gets its own bill.
6. **Invoices**: the bill. On close out, Stripe adds up the usage, pays it from the credits and shows $0.00 due.

**What Stripe cannot do, and we add:** decide *before* the work starts. Stripe is the record of the money. Solistair is the record of permission, sitting in front of it.

**Two things we found out by testing today.** Mention them: they show we went deep.

- Stripe adds usage up in whole minutes. If one tab ends and the buyer's next tab begins inside the same minute, both would be billed for that whole minute. So we start the next tab's billing only after that minute has passed.
- If you ask Stripe for the bill before its counter has caught up, the bill says zero. So we wait until Stripe shows every unit, and only then make the bill.

**One more.** If our own record book were lost, every balance can be rebuilt from Stripe's records. We tested it by deleting one.

## 7. Questions you may get, with short answers

**"Doesn't Stripe already do this?"**
Stripe counts and bills after the work. It cannot refuse a job before it starts: its counter runs 30 to 70 seconds behind, and credits are only taken off when the bill is made. We decide first, then Stripe bills.

**"Is this a feature or a company?"**
Every company that charges by usage needs this, and today each one builds it alone. We offer it on top of the Stripe setup they already have. The bigger idea is on the buyer's side: one tab, one limit and one approval across every AI service their agents use.

**"Who pays you?"**
The seller: AI companies that charge by usage, starting with Indian ones selling abroad. We would take a small share of the usage we approve. Example: a brand with 2,000 listings in five languages pays about $50 per refresh. An agency doing that for 50 brands a month bills about $30,000 a year.

**"What if two jobs ask at the same instant?"**
Only one change to a buyer's record can go through at a time. The second has to look again, sees the money is already set aside, and is refused. We ran 18,000 random actions in tests, and spending never went past the limit.

**"What if something is sent twice?"**
Each usage report carries its own label, so Stripe counts it once. Each payment can add credits only once.

**"Others already do this."**
Yes. Stripe's own guide for AI companies recommends setting credits aside. What is different here: it works on the Stripe tools a seller already uses, the limit belongs to the buyer, and it comes with pause, approve and resume. *Do not say we are first.*

**"Why cross-border?"**
The seller is in India, the buyers are in the US, UK and Singapore, and each pays in their own currency. A buyer abroad will try a vendor they have never met if they can cap what it may spend.

**"Where is the AI?"**
The work being sold is AI: a real AI model translates the listings while you watch. And the buyer's side is built for AI agents that order work by themselves.

**"What is not built?"**
Sign-up for sellers, a login on the system, and automatic top-up when the balance runs out. The buyers are made up and the money is test money. Say this plainly. Honest limits score better than discovered ones.

**"What is it built with?"**
One AWS server in Mumbai runs the site and the system behind it. Our record book is in Redis, a fast database. Stripe holds the money records.

**If you do not know the answer:** "I don't want to guess. Here is what we tested today…" and name one thing from section 6. Or hand over to your teammate.

## 8. How it fits the judging

- **Depth of Stripe usage:** six Stripe tools in one flow, plus the two findings.
- **Working demo:** live site, real Stripe records, start to finish in two minutes.
- **Originality:** permission before the work, with the limit in the buyer's hands.
- **Real-world use:** every seller that charges by usage has this problem.
- **Cross-border:** Indian seller, buyers abroad, three currencies.
- **Tracks:** all three. Usage-based (we meter usage), micro-transactions (half a cent per action), cross-border.

Judges: Manish Shah (Stripe), Sonal Saldanha (3one4), Abhiram Tarimala (Lightspeed) and Maduri Asokan (Raise). 3one4 and Lightspeed are venture investors. For the Stripe judge, lead with section 6. For the others, lead with who pays and why now: AI agents are starting to spend money on their own.

## 9. Words

**Say:** tab, limit, round, cut off, approve, close out, the check, prepaid credits, hold, set aside.

**Never say:** "escrow" or "wallet" (not allowed at this event), "first", "guaranteed", or that we are fast. The 30 to 70 seconds is Stripe's counter in our tests, not a promise about us.

## 10. If something goes wrong on stage

- **solistair.cv does not open:** use https://web.3-6-128-144.sslip.io. It is the same site on the same server.
- **No time to wait for the bill:** open a buyer that is already finished and paid: https://solistair.cv/?account=cus_VniqCEVUSlVCbK (keep it open in a second browser tab before you start). On the spare address it is https://web.3-6-128-144.sslip.io/?account=cus_VniqCEVUSlVCbK.
- **The page sits on a spinner:** reload it once. Your place is kept.
- **The QR code does not work on the judge's phone:** approve on the laptop. Same result.
- **The payment page is slow:** keep talking through section 2, or switch to the finished buyer.
- **Wi-Fi dies:** use your phone's hotspot. Nothing runs on the laptop; it is all on the server.

## 11. Before you walk up

- [ ] Submission form sent before 2:00 PM. The answers are in [SUBMISSION.md](SUBMISSION.md).
- [ ] One full practice run on the live site, including paying with the test card.
- [ ] A second browser tab open on the finished buyer (section 10).
- [ ] Signed in to Stripe in the same browser, so the "On Stripe" links open.
- [ ] Nothing with keys on screen: no `.env` file, no Stripe "API keys" page, no terminal.
- [ ] Laptop charged, hotspot ready.

## 12. Small dictionary

- **Usage-based billing:** paying for what you use, like electricity.
- **Meter:** the counter that adds up usage.
- **Prepaid credits:** money paid in advance and used up as you go, like a prepaid phone balance.
- **Hold (or reservation):** setting part of the balance aside for one job so nothing else can spend it.
- **Authorize and capture:** block an amount first, charge only the final amount later. The hotel example.
- **Ledger:** a record book of who has how much, what is held and what is spent.
- **Race:** two things happening in the same instant and both getting through. The two-ATMs example.
- **Agent:** AI software that does tasks, and spends, for a customer.
- **Checkout:** Stripe's ready-made payment page.
- **Webhook:** a message one system sends another when something happens.
- **Subscription (in Stripe):** the link between a customer and a price. Ours lasts only as long as one tab.
- **Invoice:** the bill.
- **Sandbox (test mode):** Stripe's practice area. Test cards, no real money.
- **3D Secure:** the extra check your bank does on a card payment, like an OTP. In test mode it is one button.
- **API:** the way one piece of software talks to another. Sellers' systems would use ours.
- **Cross-border:** the seller is in one country and the buyer in another.
