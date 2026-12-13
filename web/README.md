# SOLISTAIR dashboard

The buyer's console for SOLISTAIR: buy a pack, open a tab with a limit, order rounds, approve another round when one is cut off, close out, read the check. Built against `docs/FRONTEND.md`.

Next.js (App Router), TypeScript, Tailwind CSS v4. The deep-space backdrop is a small canvas starfield under a lit horizon (`components/Space.tsx`); liquid chrome is a WebGL shader (`components/Chrome.tsx`); glass and tokens are CSS (`app/globals.css`). Type is Mona Sans, self-hosted through Fontsource.

## Run

```
cd web
npm install
cp .env.example .env.local   # point it at the SOLISTAIR API
npm run dev                  # http://localhost:3000
```

## Live API or preview data

- `NEXT_PUBLIC_SOLISTAIR_API_URL` set at build time: every screen reads and writes the real API. Top-ups go through Stripe Checkout and return to this app.
- Not set: the app runs on **preview data** from `lib/preview.ts`, a labelled mock that imitates the API in the browser. It makes no Stripe calls and keeps no real ledger. The header shows a "Preview data" badge whenever it is active, and every id it produces contains `preview`. Do not present preview data as the product working.

## Deploy (Cloudflare)

The app is a static export: `next build` writes plain files to `out/`, and `wrangler.jsonc` serves that folder as Workers static assets. There is no server runtime to configure.

```
cd web
npx wrangler login                                  # once
echo NEXT_PUBLIC_SOLISTAIR_API_URL=https://<deployed-api> > .env.production.local
npm run deploy                                      # next build && wrangler deploy
```

The API URL is baked in at build time, so set it before building. With Workers Builds (Git-connected) instead: root directory `web`, build command `npm run build`, deploy command `npx wrangler deploy`, and add `NEXT_PUBLIC_SOLISTAIR_API_URL` as a build variable.

`npm run preview` builds and serves the same output locally through `wrangler dev`.

If the dashboard ever needs server rendering or API routes, move it to vinext, Cloudflare's recommended way to run Next.js on Workers; a static export cannot do either.

## Pages

- `/` the console.
- `/approve?tab=<id>` the approval page for a second device. The console shows its QR code when a round is cut off.

## Where things are

- `lib/types.ts` copy of `src/types.ts` (keep in sync).
- `lib/api.ts` the live client. `lib/useAccount.ts` the one pattern: POST an action, render the returned state, poll at `poll_ms`.
- `components/Console.tsx` layout and sections. `components/Stages.tsx` one component per step. `components/Gauge.tsx` the tab drawn as a vessel.
