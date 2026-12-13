# AGENTS.md

Shared brief for every AI agent and human working in this repo. Keep it short. Update it when a decision changes.

## What this is

**Tab: authorization for usage-based billing.** A customer or their AI agent opens a tab with a spending limit. Usage is metered in sub-cent increments against a hold on prepaid credits. At the limit the task pauses until the customer approves more or tops up in their local currency. On close only the amount used is charged and the rest is released.

One line: "Don't give your agent a credit card. Open it a tab."

## The event (hard constraints)

- Make it Count · Bengaluru (Stripe × The Product Folks), Sunday 13 December 2026. Team of 2.
- **Submission form closes 2:00 PM IST**: https://forms.gle/rwEJDsxkFMenJHqg6. Top 6 teams demo live at 2:45 PM.
- The form requires: project name, track(s) (multi-select), "Describe your project" (what it does and who it's for), **a live, deployed product URL**, and "How did you use Stripe?" (which products and APIs, and where they fit in the flow). Demo video is optional, max 2 minutes.
- Mentors (product managers) and the Stripe team shortlist from the form, so the written answers decide who gets to demo.
- The Stripe sandbox is an **India account** (country IN, default currency INR): non-INR charges fall under Stripe India's export rules.
- Tracks: Usage-Based, Cross-Border, Micro-Transactions.
- Judged on: depth of Stripe usage, working demo, originality, real-world applicability, cross-border focus.
- Rules that can disqualify:
  - Billing must run on **Stripe Billing**. No other billing infrastructure, so no Metronome.
  - Stripe **sandbox / test mode only**, test cards, synthetic data.
  - Built today. No secrets in the repo, the submission or the demo.

## Working rules

- Secrets live in `.env` (gitignored). Never print, commit or paste key values. Only `sk_test_` / `pk_test_` keys.
- Demo first: build the golden path end to end before deepening any part. Keep `main` demoable. Commit and push small and often.
- Never fake the core (the tab ledger and the Stripe calls). Mock only the periphery and label the mocks.
- Claim only what the repo can show.
- On this machine do not use `grep`, `rg` or `find` in the shell (blocked by hooks).

## Where things are

- `README.md` — the pitch.
- `research/` — research behind the idea: Stripe build path, kill-check, market evidence, judges, Codex red team.
