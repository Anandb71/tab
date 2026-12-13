/// <reference types="node" />
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import Stripe from "stripe";
import { DEFAULTS, JOB, PACES, PROFILES, SELLER, VOCABULARY, env, isProfileId, type Pace } from "./config.js";
import { LedgerError } from "./ledger.js";
import * as svc from "./service.js";
import { getStore } from "./store.js";
import { workerInfo } from "./worker.js";

export const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["content-type", "authorization", "idempotency-key"],
    maxAge: 86400,
  }),
);

const fail = (c: Context, status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  c.json({ error: { code, message, ...extra } }, status as 400);

app.onError(async (err, c) => {
  if (err instanceof LedgerError) {
    const account = c.req.param("account") ?? (c.req.param("tab") ? await svc.accountOfTab(c.req.param("tab")!).catch(() => null) : null);
    return fail(c, err.status, err.code, err.message, await svc.errorDetails(account, err.details));
  }
  if (err instanceof Stripe.errors.StripeError) {
    return fail(c, 502, "stripe_error", err.message, { stripe_code: err.code, stripe_request: err.requestId });
  }
  console.error("[tab] unhandled:", err);
  return fail(c, 500, "internal_error", "Something went wrong on the server.");
});

app.notFound((c) => fail(c, 404, "not_found", "No such route."));

async function body(c: Context): Promise<Record<string, any>> {
  try {
    const b = await c.req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}

function apiBase(c: Context): string {
  const preset = env.publicUrl();
  if (preset) return preset;
  const url = new URL(c.req.url);
  const host = c.req.header("x-forwarded-host") ?? c.req.header("host") ?? url.host;
  const proto = c.req.header("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

function pace(v: unknown): Pace {
  return typeof v === "string" && v in PACES ? (v as Pace) : "normal";
}

function httpUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function withParams(url: string, params: Record<string, string>): string {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}

// ---------------------------------------------------------------------------

app.get("/", (c) =>
  c.json({
    name: "Tab API",
    what: "Spending limits for usage-priced AI work, on Stripe Billing.",
    health: "/api/health",
    config: "/api/config",
    contract: "docs/FRONTEND.md in the repository",
  }),
);

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    mode: "test",
    store: getStore().kind,
    worker: workerInfo(),
    seller_country: SELLER.country,
    webhook_configured: !!env.webhookSecret(),
    time: new Date().toISOString(),
  }),
);

app.get("/api/config", (c) =>
  c.json({
    seller: SELLER,
    profiles: Object.values(PROFILES),
    job: {
      id: JOB.id,
      title: JOB.title,
      unit_label: JOB.unit_label,
      rounds: JOB.rounds.map((r) => ({ ...r, units: JOB.round_units })),
    },
    defaults: { profile: DEFAULTS.profile, limit_units: DEFAULTS.limit_units, rounds: DEFAULTS.rounds, pack_units: DEFAULTS.pack_units },
    vocabulary: VOCABULARY,
  }),
);

app.post("/api/accounts", async (c) => {
  const b = await body(c);
  const profile = b.profile ?? DEFAULTS.profile;
  if (!isProfileId(profile)) return fail(c, 400, "invalid_request", 'profile must be "us", "gb" or "sg".');
  return c.json(await svc.createAccount(profile), 201);
});

app.get("/api/accounts/:account", async (c) => c.json(await svc.getState(c.req.param("account"))));

app.post("/api/accounts/:account/topups", async (c) => {
  const b = await body(c);
  const returnUrl = httpUrl(b.return_url);
  if (!returnUrl) return fail(c, 400, "invalid_request", "return_url must be an http or https URL.");
  const packs = Number.isInteger(b.packs) && b.packs > 0 && b.packs <= 20 ? b.packs : 1;
  return c.json(await svc.startTopup(c.req.param("account"), { returnUrl, packs, apiBase: apiBase(c) }));
});

// Sandbox-only: pays with Stripe's test card on the server. For automated tests.
app.post("/api/accounts/:account/test-topup", async (c) => {
  const b = await body(c);
  const packs = Number.isInteger(b.packs) && b.packs > 0 && b.packs <= 20 ? b.packs : 1;
  return c.json(await svc.testTopup(c.req.param("account"), packs));
});

app.get("/api/checkout/return", async (c) => {
  const sessionId = c.req.query("session_id") ?? "";
  if (!/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) return fail(c, 400, "invalid_request", "Missing or malformed session_id.");
  const r = await svc.fulfilCheckout(sessionId, "return");
  const to = httpUrl(r.returnUrl);
  const params = { account: r.accountId ?? "", topup: r.paid ? "success" : "pending" };
  if (!to) return c.json(params);
  return c.redirect(withParams(to, params), 303);
});

app.get("/api/checkout/cancel", (c) => {
  const to = httpUrl(c.req.query("to"));
  const params = { account: c.req.query("account") ?? "", topup: "cancelled" };
  if (!to) return c.json(params);
  return c.redirect(withParams(to, params), 303);
});

app.post("/api/webhooks/stripe", async (c) => {
  const signature = c.req.header("stripe-signature");
  if (!signature) return fail(c, 400, "invalid_request", "Missing Stripe signature.");
  const raw = await c.req.text();
  let event: Stripe.Event;
  try {
    event = await svc.verify(raw, signature);
  } catch {
    return fail(c, 400, "invalid_signature", "The webhook signature did not verify.");
  }
  await svc.handleWebhook(event as unknown as Parameters<typeof svc.handleWebhook>[0]);
  return c.json({ received: true });
});

app.post("/api/accounts/:account/tabs", async (c) => {
  const b = await body(c);
  const limit = b.limit_units ?? DEFAULTS.limit_units;
  return c.json(await svc.openTab(c.req.param("account"), limit, typeof b.label === "string" ? b.label : undefined), 201);
});

app.get("/api/tabs/:tab", async (c) => c.json(await svc.getStateByTab(c.req.param("tab"))));

app.post("/api/tabs/:tab/run", async (c) => {
  const b = await body(c);
  const rounds = Array.isArray(b.rounds) ? b.rounds.filter((r: unknown) => typeof r === "string") : DEFAULTS.rounds;
  return c.json(await svc.runRounds(c.req.param("tab"), rounds, pace(b.pace)), 202);
});

app.post("/api/tabs/:tab/approve", async (c) => {
  const b = await body(c);
  if (!Number.isInteger(b.version)) return fail(c, 400, "invalid_request", "version is required: send tab.version from the state you showed.");
  const option = b.option === "buffer" ? "buffer" : b.option === "exact" ? "exact" : undefined;
  const limit = Number.isInteger(b.limit_units) ? (b.limit_units as number) : undefined;
  if (limit === undefined && !option) return fail(c, 400, "invalid_request", 'Send either option ("exact" or "buffer") or limit_units.');
  return c.json(await svc.approveTab(c.req.param("tab"), { limit, option, version: b.version }, pace(b.pace)));
});

app.post("/api/tabs/:tab/close", async (c) => c.json(await svc.closeTab(c.req.param("tab")), 202));

app.post("/api/tabs/:tab/void", async (c) => c.json(await svc.voidTab(c.req.param("tab"))));

app.post("/api/accounts/:account/naive-run", async (c) => {
  const b = await body(c);
  const limit = Number.isInteger(b.limit_units) && b.limit_units > 0 ? b.limit_units : DEFAULTS.limit_units;
  const rounds = Array.isArray(b.rounds) ? b.rounds.filter((r: unknown) => typeof r === "string") : DEFAULTS.rounds;
  return c.json(await svc.naiveRun(c.req.param("account"), limit, rounds));
});

app.get("/api/accounts/:account/stripe", async (c) => c.json(await svc.stripeTrace(c.req.param("account"))));

// --- Seller API ------------------------------------------------------------

app.post("/api/tabs/:tab/rounds", async (c) => {
  const b = await body(c);
  if (typeof b.key !== "string" || !/^[a-z0-9_-]{1,40}$/i.test(b.key)) return fail(c, 400, "invalid_request", "key must be 1 to 40 letters, digits, dashes or underscores.");
  const { accountId, result } = await svc.authorizeRound(c.req.param("tab"), b.key, b.max_units, typeof b.label === "string" ? b.label : undefined);
  const state = await svc.getState(accountId);
  if (result.outcome === "cut_off") {
    return c.json(
      {
        error: {
          code: "limit_reached",
          message: "This round does not fit under the tab's limit. It has not started and nothing was spent.",
          ...state.tab?.cut_off,
        },
        state,
      },
      402,
    );
  }
  return c.json({ outcome: result.outcome, state }, result.outcome === "started" ? 201 : 200);
});

app.post("/api/tabs/:tab/rounds/:key/pours", async (c) => {
  const b = await body(c);
  return c.json(await svc.recordPour(c.req.param("tab"), c.req.param("key"), b.units));
});

app.post("/api/tabs/:tab/rounds/:key/complete", async (c) =>
  c.json(await svc.completeRound(c.req.param("tab"), c.req.param("key"))),
);

export default app;
