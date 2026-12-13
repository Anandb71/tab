# SOLISTAIR dashboard: handoff

Written Sunday 13 December 2026, 12:45 IST, for the agent taking over frontend work. Read this, then the repo's root `AGENTS.md` and `docs/FRONTEND.md`.

## 1. Where things stand

- **What exists:** a complete buyer dashboard in `web/`, covering the whole flow in `docs/FRONTEND.md`. It builds, typechecks, and runs end to end on preview data.
- **What it has never done:** talked to the real backend. The live API client is written from the contract only. This is the biggest open risk.
- **Not committed:** `web/` is untracked in git. Nothing of mine has been committed or pushed.
- **Not deployed:** the Cloudflare config is in place and dry-run tested, but no deploy has been run.
- **Deadline:** the hackathon submission form closes at **2:00 PM IST today** and requires a live deployed URL. See root `AGENTS.md` for the form fields and disqualifying rules.

## 2. Repo and access

| | |
|---|---|
| GitHub repo | https://github.com/Anandb71/tab (private) |
| Local clone | `C:\Users\kingg\development\tab` on the user's Windows laptop (`monarch`) |
| Branch / HEAD | `main` at `b33018e` "Add frontend API contract, shared types and product config" |
| Frontend | `C:\Users\kingg\development\tab\web` (its own Next.js app and its own deployment) |

**How GitHub access actually works here.** This matters; I lost time on it.

- The agent has **no GitHub credentials**. No account is linked to Claude, and the user does not want to use the GitHub connector.
- `gh auth login` is blocked in both sandboxes. In the cloud workspace GitHub traffic goes through a gateway that rejects the login request (HTTP 415). In the Linux sandbox on the laptop the proxy allows only `git clone`, `git fetch` and plain downloads from GitHub, and says so in its 403.
- The user's own terminal has a working, signed-in `gh`. **The user runs every clone, commit, push and deploy.** Give them exact commands.
- The agent reads and writes the repo through the connected folder `C:\Users\kingg\development` (shell path `$HOME/mnt/development/tab`).

**Git caveats inside the laptop sandbox.**

- File deletion is off there by default, so `git commit`, `pull`, `stash`, `checkout` and `reset` can leave `.lock` files or fail. Do not run state-changing git commands from the sandbox. Read-only ones (`log`, `ls-files`, `branch`) are fine with `-c safe.directory='*'`.
- `git status` from the sandbox showed tracked files as modified right after the clone. I did not investigate; treat the user's own `git status` as the truth.

**Not mine, appeared in the repo root during the session:** `cloudflare.config.ts`, `vite.config.ts`, `.claude/`, `node_modules/`, and new `dev` / `deploy` scripts in the root `package.json`. They set up the **backend** as a Cloudflare Worker named `stripe-demo` with entrypoint `./src/worker.ts`. That file does not exist locally yet; `src/` holds only `config.ts` and `types.ts`. I did not touch any of it. The backend owns `src/`, `scripts/`, `test/`, `docs/`, `research/` and the root config files.

## 3. What was built

One page that changes with the state of the account, plus an approval page.

| Step | What the buyer sees | API call |
|---|---|---|
| Start | Pitch line, three buyer profiles to pick from | `GET /api/config`, `POST /api/accounts` |
| Pack | Pack price in local currency, test card with copy button, pay button | `POST /api/accounts/:account/topups`, redirect to `checkout_url` |
| Tab | Limit stepper (steps of 100 units, capped at available balance) | `POST /api/accounts/:account/tabs` |
| Rounds | Language chips, order button, live gauge and round list | `POST /api/tabs/:tab/run`, then polling |
| Cut off | What was refused and why, the two ready-made approvals, QR code to the approval page | `POST /api/tabs/:tab/approve` |
| Done | Close out, or order more rounds on the same tab | `POST /api/tabs/:tab/close` |
| Settling | Progress from `check.stripe_units_seen` | polling |
| Check | Used, released, credits applied, due by card, Stripe invoice link | from `history[0].check` |

Always present once a buyer exists: balance (available, prepaid, held, spent, payment count), Stripe object links, the activity feed with a shape per source (ledger, Stripe, webhook), and "the same job without a tab" (`POST /api/accounts/:account/naive-run`).

**Pages:** `/` is the console. `/approve?tab=<id>` is the second-device approval page; it needs only the tab id and polls `GET /api/tabs/:tab`.

### File map

| File | Lines | Role |
|---|---|---|
| `app/layout.tsx`, `app/page.tsx`, `app/approve/page.tsx` | 35 | Shell, metadata, font import, the two routes |
| `app/globals.css` | 313 | All tokens and materials: palette, type classes, glass, chrome button, gauge fills, motion |
| `components/Console.tsx` | 485 | Page layout, header, stage selection, tab hero, rounds, balance, Stripe links, feed, comparison |
| `components/Stages.tsx` | 318 | One component per step: `Welcome`, `BuyPack`, `OpenTab`, `OrderRounds`, `CutOff`, `Settling`, `TheCheck` |
| `components/Gauge.tsx` | 96 | The tab drawn as a vessel |
| `components/Chrome.tsx` | 126 | WebGL liquid-chrome shader (used inside the gauge) |
| `components/Space.tsx` | 120 | Background: canvas starfield plus the lit horizon |
| `components/Approve.tsx` | 138 | The approval page |
| `components/ui.tsx` | 93 | `Panel`, `Pill`, `Spinner`, `useTween`, `CopyText`, `Out` |
| `lib/types.ts` | 221 | **Verbatim copy of `src/types.ts`.** Re-copy if the backend changes it |
| `lib/contract.ts` | 72 | Shapes from the doc that are not in `types.ts` (`TabConfig`, `NaiveRun`, `Health`, `TopupResult`), `ApiFailure`, the `TabApi` interface |
| `lib/api.ts` | 74 | Live client and the live/preview switch |
| `lib/useAccount.ts` | 219 | The one data pattern: boot, restore account, poll, actions |
| `lib/preview.ts` | 465 | Labelled mock of the API in the browser |
| `lib/money.ts` | 30 | Same arithmetic as the backend's `money()`, plus small formatters |
| `scripts/walkthrough.py` | 78 | Headless-Chrome walk through the whole preview flow with screenshots |
| `wrangler.jsonc`, `next.config.ts` | | Cloudflare static-assets deploy; static export |

## 4. How it works

**Data pattern.** Exactly what the contract asks for: POST an action, render the `AccountState` it returns, keep polling `GET /api/accounts/:account` at the returned `poll_ms` (clamped to 200 ms to 8 s, paused while the page is hidden). All of it is in `lib/useAccount.ts`. The account id is read from `?account=` on return from Checkout, otherwise from `localStorage` key `solistair.account`.

**Stage selection.** `stageOf()` in `Console.tsx` derives one of `welcome | pack | open | order | pouring | cut_off | ready | settling | check` from the state. Nothing else decides what the main area shows.

**Live or preview.**

- `NEXT_PUBLIC_SOLISTAIR_API_URL` set at build time: live client.
- Not set: `lib/preview.ts`, a mock that imitates the API in the browser using `localStorage`. It makes no Stripe calls. The header shows a "Preview data" badge, every id it makes contains `preview`, and its feed lines that stand in for Stripe begin with "Preview:".
- If the live API is unreachable, the page says so and offers preview data for that browser session.
- Root `AGENTS.md` says never fake the core and label every mock. The preview exists for design and as a fallback; **it must not be submitted or demoed as the product working.**

**Static export.** `next.config.ts` sets `output: "export"`. Every page is static and all data is fetched in the browser, so `next build` writes plain files to `out/` and Cloudflare serves them. Consequences: no API routes, no server components that fetch, no dynamic route segments (that is why approval uses `?tab=` and not `/approve/[tab]`), and the API URL is baked in at build time.

**Next.js version.** This is Next 16.5.1 with React 19.3.1 and Tailwind 4.3.3 through `@tailwindcss/turbopack`. `web/AGENTS.md` (generated by Next) warns that this version differs from older ones and points at `node_modules/next/dist/docs/`. Read the relevant guide there before changing routing or config.

## 5. How I worked, so you can repeat it

1. Read the contract, types and config from the laptop clone.
2. Built in the cloud workspace, where `npm` works, at `/home/claude/tabrepo/web`. That copy does not outlive the session; **the laptop folder is the source of truth.**
3. After each change: `npx tsc --noEmit`, `npm run build`, then served the build and ran the headless walkthrough (now `scripts/walkthrough.py`) and looked at the screenshots.
4. Copied source files to the laptop folder. No `node_modules`, `.next` or `out` were copied; the user runs `npm install`.

If you build in a sandbox too, restart the local server after every rebuild. A server left running on an old build serves missing script files and the page sits on its spinner.

## 6. Design

### Brief, in the user's words over the session

Professional, black and white to black and silver, liquid chrome and liquid glass, strong typography, Apple's design philosophy. Then: deep space, minimal. Then: everything connected, nothing that looks like modules, "we are not making Azure or AWS", no modal-style boxes, continuous pages.

### Principles

1. **One continuous page.** Sections sit directly on the sky and are separated by a hairline and space. There are no cards. `Panel` renders a `.flow` section; do not reintroduce boxed containers.
2. **Material means something.** Chrome is money actually poured. Frosted, hatched glass is money reserved for work in flight. An outline with nothing inside is a round that was refused. Glass is otherwise kept to things that float: the header bar, buttons, chips, the gauge well.
3. **No hue.** State is carried by luminance, texture and shape. The feed distinguishes sources by shape (filled dot, ring, diamond), not color.
4. **One loud thing per screen.** The poured figure and the gauge. Everything around them is quiet.
5. **Deference.** Content first, chrome second: one left edge, generous space, type doing the hierarchy.
6. **Motion answers something.** Figures ease toward new values, the gauge fill moves with the pour, new blocks rise once. No scroll effects, no hover theatrics. `prefers-reduced-motion` stills the stars, the shader and the transitions.

### Palette (`@theme` in `globals.css`)

| Token | Value | Use |
|---|---|---|
| `ground` | `#000000` | Page. True black, not a tinted near-black |
| `graphite` | `#16171a` | Reserved for surfaces; barely used |
| `steel` | `#8b9098` | Secondary text, captions |
| `silver` | `#c9cdd3` | Body text |
| `chrome` | `#f4f5f7` | Headings, values, emphasis |
| `hairline` | white at 10% | Section and row rules |

`--chrome-gradient` is the silver gradient behind `.chrome-text` and the primary button.

### Typography

**One family: Mona Sans Variable** (GitHub's typeface), self-hosted from `@fontsource-variable/mona-sans` via its `wdth.css` build. It is a sans-serif grotesque with two axes in use: weight 200 to 900 and width 75% to 125%. The width axis is the whole typographic idea: one family, opened wide for display and left normal for reading. No second typeface and no monospace.

| Role | Class | Settings |
|---|---|---|
| Money figures | `.figure` | width 122%, weight 300, tracking -0.035em, line-height 0.95. Sizes 30 to 104 px |
| Headings | `.title` | width 112%, weight 500, tracking -0.02em. Sizes 18 to 56 px |
| Body and UI | (default) | width 100%, 15 px on 1.5; lead paragraphs 17 px |
| Captions | | 12 to 14 px in `steel` |
| Wordmark | | 16 px, weight 600, width 120%, tracking 0.16em |

Rules I held to:

- Sentence case everywhere. The only capitals are the SOLISTAIR wordmark.
- **Proportional figures, on purpose.** Mona Sans draws its tabular figures with a slashed zero, which reads as code. The `.nums` class therefore sets `font-variant-numeric: normal`. Do not switch on `tabular-nums`.
- Line length under about 62 characters for paragraphs.
- No middle-dot strings, no arrows on buttons, no eyebrow labels above headings.

### Layout

Max width 1240 px. Two columns from 1024 px up: the main flow, and a 340 px account rail divided by one vertical hairline. Below that it is a single column. The header is the one floating glass bar, sticky, with the four real steps (Pack, Tab, Rounds, Check).

### Background

`Space.tsx`: a sparse, seeded field of white stars on black, drifting very slowly, under `.limb`, the lit edge of a huge body just out of frame above the header. It is the only light source and gives the header glass something to bend.

### Directions already tried and rejected. Do not redo them.

- Full-page liquid chrome behind glass cards: rejected for deep space and "no modules".
- An eclipsed planet with a chrome ring whose lit arc tracked the tab: the user saw it and asked to go back to the horizon. The current background is their choice.

### Copy

Uses the contract's vocabulary exactly: pack, tab, limit, round, pour, last call, cut off, another round, close out, the check. Buttons say what they do ("Open tab with a $3.00 limit", "Close out"). Errors state what happened and what to do. Formatted money always comes from the API's `formatted` field, or from `lib/money.ts` for values the user is still choosing.

**Naming.** The product name shown is SOLISTAIR. The concept word "tab" is kept. The repo folder, the backend docs and `src/` still say Tab; I did not rename them.

## 7. Verified and not verified

**Verified**

- `npx tsc --noEmit` and `npm run build` pass. Output is three static routes plus the icon.
- `npx wrangler deploy --dry-run` reads the `out/` directory.
- Served through `wrangler dev`: `/` and `/approve` return 200, an unknown path returns 404.
- The full preview flow, driven in headless Chrome at 1440 px: create buyer, credit pack, open tab, order two rounds, cut off, approve from the phone-sized approval page, resume, comparison, close out, settle, check. No console errors. Also viewed at 390 px.

**Not verified**

- Anything against the real API. No request has ever left `lib/api.ts`.
- The Stripe Checkout round trip and the `?account=&topup=` return handling.
- A real Cloudflare deploy.
- Safari and Firefox. WebGL was exercised only through software rendering in headless Chrome.
- Screen readers. Roles and labels are in place but untested with one.

## 8. Assumptions to check against the real backend

These are the places where I had to guess from the contract. Check each one first when the API is up.

1. **`tab.reserved`.** The gauge assumes it is the full maximum of every running round until that round commits, and shows pour progress from each running round's `done`. The big figure is `tab.spent` plus the `done` of running rounds. If the backend reduces `reserved` as work completes, or adds to `spent` during a round, the gauge will double count.
2. **Cut off while another round runs.** The UI expects `tab.state = "cut_off"` with `tab.cut_off` filled as soon as a round is refused, even while an earlier round is still pouring.
3. **After settlement.** The UI expects `tab` to become `null` and the closed tab, with its `check`, to be `history[0]`. The check is shown until the buyer presses "Open another tab"; that dismissal is in component state only, so a reload shows the check again.
4. **Top-up.** `return_url` is sent as `origin + pathname`. With an open tab, "Buy another pack" redirects straight to Checkout.
5. **Errors.** Every failure shows the API's `message` in a notice. A 409 also refetches state. The `shortfall` details on 402 responses are not rendered.
6. **`options[].label`.** Approval buttons print the API's label, and append ", with headroom" to the `buffer` option.
7. **CORS.** The doc says it is open to any origin. The frontend sends `content-type: application/json` on POSTs, which triggers a preflight.
8. **Preview differences.** The mock funds by `via: "test"`, has no webhooks, pours 8 units every 110 ms, settles in 4.2 s and fixes every round at 400 units.

## 9. Not built

- `GET /api/accounts/:account/stripe`, the live read of what Stripe holds. The "On Stripe" section shows only the ids and links already in state. This is worth building: the judges score depth of Stripe usage.
- `POST /api/tabs/:tab/void`.
- A custom limit on approval (`{ limit_units, version }`); only the two ready-made options are offered.
- `GET /api/health` is in the client but nothing displays it (store, worker mode, webhook configured).
- Pace selection for runs; the client always sends `"normal"`.
- Tests. There are none beyond the walkthrough script.

## 10. What to do next, in order

1. **Get `web/` committed and pushed.** Give the user the commands in section 12. Until then the work exists only on one laptop.
2. **Wire to the real API as soon as it answers.** Put its URL in `web/.env.local`, run `npm run dev`, and walk the flow with the `us` test card `4242 4242 4242 4242`. Work through section 8 as you go. Expect to fix things in `lib/useAccount.ts`, `components/Gauge.tsx` and `stageOf()`.
3. **Deploy to Cloudflare** with the API URL set (section 12). The frontend Worker is named `solistair`; the backend's is `stripe-demo`, so they do not collide. Then check on the deployed URL that Checkout returns to the right origin.
4. **Build the live Stripe read** (section 9, first item), as a section in the account rail that loads on demand.
5. Then the smaller gaps: health line, void, custom approval limit.
6. Update root `AGENTS.md` "Where things are" with a line for `web/` once it is in the repo. That file is the shared brief; ask the user before editing it.

## 11. Rules that bind you here

From root `AGENTS.md`, which wins over this file if they disagree:

- No secrets in the repo, the submission or the demo. Only `sk_test_` / `pk_test_` keys, in a gitignored `.env`. The frontend needs no secret at all: its one variable is a public URL.
- Never fake the core (the ledger and the Stripe calls). Mock only the periphery and label it.
- Claim only what the repo can show.
- Keep `main` demoable; commit small and often.
- On the user's machine, do not use `grep`, `rg` or `find` in the shell: hooks block them.

From this session:

- Do not try to sign in to GitHub from a sandbox, and do not ask for tokens or passwords in chat.
- Do not edit backend-owned paths.
- Do not present preview data as the product working.

## 12. Commands for the user's terminal

Run locally:

```
cd C:\Users\kingg\development\tab\web
npm install
copy .env.example .env.local
npm run dev
```

Commit and push:

```
cd C:\Users\kingg\development\tab
git add web
git commit -m "Add SOLISTAIR dashboard"
git push
```

Deploy to Cloudflare (the API URL is baked in at build time, so set it first):

```
cd C:\Users\kingg\development\tab\web
npx wrangler login
echo NEXT_PUBLIC_SOLISTAIR_API_URL=https://<deployed-api-url> > .env.production.local
npm run deploy
```

`npm run preview` builds and serves the same output locally through `wrangler dev`. It defaults to port 8787, the same port the backend uses locally, so pass a different port if both are running. Deploying without the variable produces a site that runs on preview data and shows the badge.

If the dashboard ever needs server rendering or API routes, a static export cannot do it. Cloudflare's recommended route for Next.js on Workers is vinext; I did not use it because this app has no server code.
