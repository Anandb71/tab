# Tab: brief for anyone (human or agent) working in this repo

## What this is

Tab lets an AI company sell work by the fraction of a cent to customers abroad, with a spending limit the customer sets and a decision made before the work starts. One line: **Don't give your agent a credit card. Open it a tab.** It is a product, not a feature: describe it that way.

- Live API: **https://api.solistair.cv** (AWS EC2 in Mumbai behind Caddy, Upstash Redis, Stripe sandbox, webhook registered). The same server also answers at `https://3-6-128-144.sslip.io`, which works even before the domain's DNS record resolves.
- Hosting is AWS only, through the CLI profile `arbor`, region `ap-south-1`. Not Vercel.
- Frontend: built by the teammate in `web/`. The backend owner does not touch frontend files or decide how anything looks. The contract is [docs/FRONTEND.md](docs/FRONTEND.md).
- Live site: **https://solistair.cv**, served by the same AWS host, under the product name Solistair. `https://web.3-6-128-144.sslip.io` is the same build and works without the domain: use it whenever the domain's root DNS record is missing or wrong (the host adds `solistair.cv` by itself once that record points at it). Whatever is in `web/` on `main` is built and put there by `scripts/aws/web-watch.ps1` while that script is running on the backend owner's laptop; nothing under `web/` is changed. Each site address calls the API under `/api` on its own origin.
- Form answers, demo script and judge questions: [docs/SUBMISSION.md](docs/SUBMISSION.md).

## The event (hard constraints)

- Make it Count · Bengaluru, Sunday 13 Dec 2026. Team of 2.
- **Submission form closes 2:00 PM IST**: https://forms.gle/rwEJDsxkFMenJHqg6. It needs a live deployed product URL and "How did you use Stripe?". Top 6 demo at 2:45 PM.
- Criteria: depth of Stripe usage, working demo, originality, real-world use, cross-border focus.
- Rules that disqualify: billing must use Stripe Billing (no Metronome or other billing system); sandbox and test cards only; built today; no secrets in the repo, the form, screenshots or the demo; buyers must be outside India. Never say "escrow" or "wallet".

## Decisions made (do not reopen without a reason)

- **Core idea:** payment is not permission. A tab is a hold on prepaid credit; every round of work reserves its full cost before it starts; a round that does not fit is cut off (402) before spending anything; the buyer approves a higher limit with no new payment.
- **Vocabulary:** pack, tab, limit, round, pour, last call, cut off, another round, close out, the check. Use these words in the API, the UI and the pitch.
- **Demo seller:** Lipi, a Bengaluru studio localizing product listings at half a US cent per listing. Buyers in Austin (USD), London (GBP), Singapore (SGD). Defaults: pack 1,000 listings, limit 600, rounds of 400.
- **Stripe mapping:** pack = Checkout payment, then a credit grant (created by the webhook, or by the redirect if it gets there first; idempotent). Tab = one subscription on a metered price. Round = one meter event with an identifier. Check = the subscription's final invoice with credits applied.
- **Ledger:** one JSON document per buyer in Redis, changed only by compare-and-set. Pure rules in `src/ledger.ts`. Stripe is the record of money; the ledger can be rebuilt from it.
- **Known Stripe behaviour we handle:** meters lag 30 to 70 seconds, so closing waits for the invoice preview to show every unit; usage is summed in whole UTC minutes per customer, so a new tab's subscription starts after the minute in which the previous tab closed; cards on an India account need 3D Secure, which Checkout handles.

## Working rules

- Secrets live in `.env` (gitignored) and in `/opt/tab/.env` on the AWS host. Never print, commit or paste a key. Sandbox keys only.
- Never fake the core (holds, cut-off, settlement). Mock only the edges and label them (`simulated: true`).
- Claim only what the repo and the live URL can show.
- Prefix every Stripe object name with "Tab" and tag it `metadata.app = "tab"`. Leave other objects in the sandbox alone.
- On this machine `grep`, `rg` and `find` are blocked by hooks. Use Arbor (`arbor query "name" .`).
- Commit and push after every milestone.

## Commands

```
npm run dev                                         # API on http://localhost:8787
npm test                                            # ledger and worker tests
npm run typecheck
npx tsx scripts/e2e.ts https://api.solistair.cv   # whole flow against the live API (add: us|gb|sg, then "again" for a second tab)
npx tsx scripts/webhook.ts https://api.solistair.cv   # re-register the webhook, saves the secret to .env
pwsh scripts/aws/deploy.ps1                         # build the API into one file and put it on the AWS host
pwsh scripts/aws/web-watch.ps1                      # keep the site on AWS in step with web/ on main (add -Once for a single deploy)
```

AWS host: instance `i-017a12bd1d3032056` (t3.small, tag `app=tab`), Elastic IP `3.6.128.144` (also in `scripts/aws/host.txt`), security group `tab-api`, SSH key `~/.ssh/tab-api.pem` (SSH is open only to the address it was set up from). First-boot setup is `scripts/aws/user-data.sh`; the app runs as the systemd unit `tab`, Caddy as `caddy`, and the unit `tab-dns` runs `scripts/aws/dns-watch.sh`, which writes Caddy's configuration and adds each `solistair.cv` hostname once its DNS record points at the host. `scripts/aws/web-release.sh` (on the host as `/opt/tab/web-release.sh`) switches the site to a new build. The domain's DNS is managed at hola.cv: A records for `@`, `api` and `www`, all to the Elastic IP.

## Where things are

`src/ledger.ts` rules · `src/service.ts` transactions, worker, settlement · `src/stripe.ts` Stripe calls · `src/app.ts` routes · `src/types.ts` response types (safe to import from the frontend) · `src/config.ts` seller, buyers, prices · `scripts/` end-to-end run, webhook setup, sandbox probes · `test/` · `research/` (06 is the sandbox findings).
