// The product: ledger transactions, the worker that runs rounds, and settlement on Stripe.

import { randomBytes } from "node:crypto";
import { buildCatalog } from "./catalog.js";
import { DEFAULTS, JOB, PACES, PROFILES, money, type Pace } from "./config.js";
import * as L from "./ledger.js";
import { getStore } from "./store.js";
import * as S from "./stripe.js";
import type { AccountState, Check, FeedEvent, Money, ProfileId, Round, Tab } from "./types.js";
import { localizeChunk, workerInfo } from "./worker.js";

const nowIso = () => new Date().toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rid = (prefix: string) => prefix + randomBytes(6).toString("hex");

/** Keeps work going after the response is sent. On Vercel this holds the function open until it finishes. */
export function background(p: Promise<unknown>): void {
  const guarded = p.catch((e) => console.error("[tab] background task failed:", (e as Error)?.message ?? e));
  const ctx = (globalThis as Record<symbol, any>)[Symbol.for("@vercel/request-context")]?.get?.();
  if (ctx?.waitUntil) ctx.waitUntil(guarded);
}

// ---------------------------------------------------------------------------
// Transactions and the feed
// ---------------------------------------------------------------------------

/** Runs a ledger change with compare-and-set. If another request got there first, it re-reads and decides again. */
async function tx<T>(accountId: string, fn: (doc: L.Doc) => T): Promise<{ doc: L.Doc; result: T }> {
  const store = getStore();
  for (let i = 0; i < 20; i++) {
    const cur = await store.get(accountId);
    if (!cur) throw new L.LedgerError("not_found", 404, "No such account.");
    const doc: L.Doc = structuredClone(cur);
    const result = fn(doc);
    doc.v = cur.v + 1;
    if (await store.cas(accountId, cur.v, doc)) return { doc, result };
    await sleep(2 + Math.random() * 10 * (i + 1));
  }
  throw new L.LedgerError("busy", 503, "The ledger is busy. Try again.");
}

async function emit(
  accountId: string,
  type: string,
  source: FeedEvent["source"],
  message: string,
  data?: Record<string, unknown>,
): Promise<void> {
  const ev: FeedEvent = { id: rid("ev_"), at: nowIso(), type, source, message, data };
  try {
    await getStore().pushFeed(accountId, ev);
  } catch (e) {
    console.error("[tab] feed write failed:", (e as Error).message);
  }
}

async function accountOfTab(tabId: string): Promise<string> {
  const id = await getStore().getTabIndex(tabId);
  if (!id) throw new L.LedgerError("not_found", 404, "No such tab.");
  return id;
}

// ---------------------------------------------------------------------------
// Views: ledger units -> money in the buyer's currency
// ---------------------------------------------------------------------------

let dashBase: string | null = null;
async function dashboard(): Promise<string> {
  if (dashBase === null) {
    const preset = process.env.STRIPE_DASHBOARD_BASE;
    if (preset) dashBase = preset.replace(/\/+$/, "");
    else {
      const acct = await S.getAccountId();
      dashBase = acct ? `https://dashboard.stripe.com/${acct}/test` : "https://dashboard.stripe.com/test";
    }
  }
  return dashBase;
}

function fromMinor(minor: number, profileId: ProfileId): Money {
  const p = PROFILES[profileId];
  const m = money(minor / Number(p.unit_price_minor), p);
  return { ...m, units: Math.round(m.units * 1000) / 1000 };
}

function viewRound(r: L.RoundRec, pid: ProfileId): Round {
  const p = PROFILES[pid];
  return {
    key: r.key,
    label: r.label,
    state: r.state,
    max: money(r.max, p),
    done: money(r.done, p),
    starts: r.starts,
    started_at: r.started_at,
    completed_at: r.completed_at,
    sample: r.sample,
    simulated: r.simulated,
    stripe_meter_event: r.meter,
  };
}

function viewCheck(c: L.CheckRec, pid: ProfileId, dash: string): Check {
  const p = PROFILES[pid];
  return {
    status: c.status,
    used: money(c.used, p),
    released: money(c.released, p),
    credits_applied: c.credits_applied_minor === undefined ? undefined : fromMinor(c.credits_applied_minor, pid),
    amount_due: c.amount_due_minor === undefined ? undefined : fromMinor(c.amount_due_minor, pid),
    stripe_units_seen: c.seen_units,
    stripe_invoice: c.invoice ? { ...c.invoice, dashboard_url: `${dash}/invoices/${c.invoice.id}` } : undefined,
    settled_at: c.settled_at,
    error: c.error,
  };
}

function viewTab(doc: L.Doc, t: L.TabRec, dash: string): Tab {
  const p = PROFILES[doc.profile];
  const m = (u: number) => money(u, p);
  const live = doc.tab?.id === t.id;
  const res = live ? L.reserved(t) : 0;
  const info = live ? L.cutOffInfo(doc, DEFAULTS.buffer_units) : null;
  const options: NonNullable<Tab["cut_off"]>["options"] = [];
  if (info) {
    options.push({ id: "exact", limit: m(info.min_limit), label: "Exactly what the waiting work needs" });
    if (info.buffer_limit) options.push({ id: "buffer", limit: m(info.buffer_limit), label: "The waiting work plus a buffer" });
  }
  return {
    id: t.id,
    label: t.label,
    state: t.state,
    version: t.version,
    limit: m(t.limit),
    spent: m(t.spent),
    reserved: m(res),
    room: m(live && (t.state === "open" || t.state === "cut_off") ? t.limit - t.spent - res : 0),
    last_call: t.last_call,
    rounds: t.rounds.map((r) => viewRound(r, doc.profile)),
    approvals: t.approvals.map((a) => ({ at: a.at, from: m(a.from), to: m(a.to), payment_required: false as const })),
    cut_off: info
      ? {
          round_key: info.round_key,
          round_label: info.round_label,
          needed: m(info.needed),
          room: m(info.room),
          min_limit: m(info.min_limit),
          available_outside_tab: m(info.available_outside_tab),
          payment_needed: m(info.payment_needed),
          options,
        }
      : undefined,
    check: t.check ? viewCheck(t.check, doc.profile, dash) : undefined,
    opened_at: t.opened_at,
    closed_at: t.closed_at,
    stripe: { subscription: t.sub, subscription_url: t.sub ? `${dash}/subscriptions/${t.sub}` : undefined },
  };
}

async function view(doc: L.Doc): Promise<AccountState> {
  const p = PROFILES[doc.profile];
  const m = (u: number) => money(u, p);
  const [dash, feed, cat] = await Promise.all([
    dashboard(),
    getStore().feed(doc.id, 60),
    S.getCatalog().catch(() => null),
  ]);
  const b = L.balance(doc);
  const tab = doc.tab;
  const busy = !!tab && (tab.state === "closing" || tab.rounds.some((r) => r.state === "running" || r.state === "queued"));
  return {
    account: { id: doc.id, profile: p, created_at: doc.created_at },
    balance: { funded: m(b.funded), spent: m(b.spent), held: m(b.held), available: m(b.available), payments: b.payments },
    funding: doc.funding.map((f) => ({
      checkout_session: f.session,
      credit_grant: f.grant,
      amount: m(f.units),
      at: f.at,
      via: f.via,
    })),
    tab: tab ? viewTab(doc, tab, dash) : null,
    history: doc.history.map((t) => viewTab(doc, t, dash)),
    feed,
    stripe: {
      customer: doc.id,
      customer_url: `${dash}/customers/${doc.id}`,
      meter: cat?.meter,
      meter_url: cat ? `${dash}/billing/meters/${cat.meter}` : undefined,
    },
    poll_ms: busy ? 400 : tab?.state === "cut_off" ? 1500 : 3000,
    server_time: nowIso(),
  };
}

// ---------------------------------------------------------------------------
// Accounts and funding
// ---------------------------------------------------------------------------

export async function createAccount(profileId: ProfileId): Promise<AccountState> {
  const p = PROFILES[profileId];
  const customer = await S.createBuyer(profileId);
  const doc = L.newDoc(customer.id, profileId, nowIso());
  doc.v = 1;
  await getStore().cas(customer.id, 0, doc);
  await emit(customer.id, "account.created", "stripe", `${p.buyer_name} in ${p.city} is now Stripe customer ${customer.id}.`, {
    customer: customer.id,
    currency: p.currency,
  });
  return view(doc);
}

/**
 * Stripe is the record of money, so an account the store has lost can be rebuilt from it:
 * what was granted, and what is left, give what was funded and spent.
 */
async function loadDoc(accountId: string): Promise<L.Doc> {
  const store = getStore();
  const cur = await store.get(accountId);
  if (cur) return cur;
  if (!/^cus_[A-Za-z0-9]+$/.test(accountId)) throw new L.LedgerError("not_found", 404, "No such account.");
  const profileId = await S.getBuyerProfile(accountId);
  if (!profileId) throw new L.LedgerError("not_found", 404, "No such account.");
  const p = PROFILES[profileId];
  const t = await S.trace(accountId);
  // Any tab left open on Stripe is settled first, so its usage is billed and counted.
  for (const sub of t.subscriptions) {
    if (sub.status === "active" && sub.tab) await S.settleSubscription(sub.id).catch(() => null);
  }
  const left = (await S.creditBalanceMinor(accountId)) ?? 0;
  const doc = L.newDoc(accountId, profileId, nowIso());
  let granted = 0;
  for (const g of [...t.credit_grants].reverse()) {
    granted += g.amount_minor;
    doc.funding.push({
      session: `restored:${g.id}`,
      grant: g.id,
      units: Math.round(g.amount_minor / Number(p.unit_price_minor)),
      at: g.created,
      via: "return",
    });
  }
  doc.spent_closed = Math.max(0, Math.round((granted - left) / Number(p.unit_price_minor)));
  doc.v = 1;
  if (await store.cas(accountId, 0, doc)) {
    await emit(accountId, "account.restored", "stripe", "Balance rebuilt from Stripe credit grants and invoices.");
    return doc;
  }
  return (await store.get(accountId)) ?? doc;
}

export async function getState(accountId: string): Promise<AccountState> {
  let doc = await loadDoc(accountId);
  if (doc.tab) {
    await nudge(doc);
    doc = (await getStore().get(accountId)) ?? doc;
  }
  return view(doc);
}

export async function getStateByTab(tabId: string): Promise<AccountState> {
  return getState(await accountOfTab(tabId));
}

export async function startTopup(
  accountId: string,
  args: { returnUrl: string; packs: number; apiBase: string },
): Promise<{ checkout_url: string; checkout_session: string }> {
  const doc = await loadDoc(accountId);
  const p = PROFILES[doc.profile];
  const session = await S.createTopupSession({
    customer: accountId,
    profile: p,
    packs: args.packs,
    apiBase: args.apiBase,
    returnUrl: args.returnUrl,
  });
  await emit(
    accountId,
    "topup.started",
    "stripe",
    `Stripe Checkout opened for ${money(DEFAULTS.pack_units * args.packs, p).formatted} in ${p.currency.toUpperCase()}.`,
    { checkout_session: session.id },
  );
  if (!session.url) throw new Error("Stripe did not return a Checkout URL.");
  return { checkout_url: session.url, checkout_session: session.id };
}

/**
 * Turns a paid Checkout session into spendable balance. Called by the webhook and by the
 * buyer's redirect; whichever comes second finds the work done and changes nothing.
 */
export async function fulfilCheckout(
  sessionId: string,
  via: "webhook" | "return",
): Promise<{ accountId: string | null; paid: boolean; returnUrl: string | null; added: boolean }> {
  const session = await S.retrieveSession(sessionId);
  const meta = session.metadata ?? {};
  const accountId = typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null);
  const returnUrl = meta.return_url ?? null;
  if (meta.app !== "tab" || meta.kind !== "pack" || !accountId) return { accountId, paid: false, returnUrl, added: false };
  if (session.payment_status !== "paid") return { accountId, paid: false, returnUrl, added: false };
  const added = await fund(accountId, Number(meta.units) || DEFAULTS.pack_units, session.id, via);
  return { accountId, paid: true, returnUrl, added };
}

async function fund(accountId: string, units: number, ref: string, via: L.FundingRec["via"]): Promise<boolean> {
  const doc = await loadDoc(accountId);
  if (doc.funding.some((f) => f.session === ref)) return false;
  const p = PROFILES[doc.profile];
  const grant = await S.grantCredits({ customer: accountId, profile: p, units, ref });
  const { result } = await tx(accountId, (d) => L.addFunding(d, { session: ref, grant: grant.id, units, at: nowIso(), via }));
  if (result.added) {
    await emit(
      accountId,
      "funding.confirmed",
      "stripe",
      `${money(units, p).formatted} paid. Stripe credit grant ${grant.id} created (${via === "webhook" ? "by the webhook" : via === "return" ? "on the buyer's return" : "test payment"}).`,
      { via, credit_grant: grant.id, units },
    );
  }
  return result.added;
}

/** Sandbox-only shortcut for automated tests: a server-side test card payment instead of the Checkout page. */
export async function testTopup(accountId: string, packs: number): Promise<AccountState> {
  const doc = await loadDoc(accountId);
  const units = DEFAULTS.pack_units * packs;
  const pay = await S.testPayment({ customer: accountId, profile: PROFILES[doc.profile], units });
  await fund(accountId, units, pay.id, "test");
  return getState(accountId);
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

export async function openTab(accountId: string, limit: number, label?: string): Promise<AccountState> {
  await loadDoc(accountId);
  const tabId = rid("tab_");
  const { doc } = await tx(accountId, (d) =>
    L.openTab(d, { id: tabId, limit, label: label?.slice(0, 80) || JOB.title, now: nowIso() }),
  );
  const p = PROFILES[doc.profile];
  await getStore().setTabIndex(tabId, accountId);
  await emit(accountId, "tab.opened", "tab", `Tab opened with a limit of ${money(limit, p).formatted}. That much of the balance is now held.`, {
    tab: tabId,
    limit_units: limit,
  });
  const wait = subscriptionSafeAt(doc) - Date.now();
  if (wait > 0) {
    // The hold is live now; the Stripe subscription follows once the previous tab's usage minute has passed.
    background(sleep(wait).then(() => ensureSubscription(accountId, tabId)));
  } else {
    try {
      await ensureSubscription(accountId, tabId);
    } catch (e) {
      // No Stripe subscription means no way to bill: undo the hold and report it.
      await tx(accountId, (d) => L.voidTab(d, tabId, nowIso())).catch(() => null);
      throw e;
    }
  }
  return getState(accountId);
}

/**
 * Stripe adds up meter usage in whole UTC minutes, per customer. Two tabs of one buyer that
 * touch the same minute would each be billed for all of that minute's usage. So a new tab's
 * subscription starts only after the minute in which the previous tab closed.
 */
function subscriptionSafeAt(doc: L.Doc): number {
  const prev = doc.history.find((t) => t.spent > 0 && t.closed_at);
  return prev?.closed_at ? (Math.floor(Date.parse(prev.closed_at) / 60_000) + 1) * 60_000 + 1500 : 0;
}

/** Creates the tab's Stripe subscription if it is time and it does not exist yet. Safe to call repeatedly. */
async function ensureSubscription(accountId: string, tabId: string): Promise<string | null> {
  const doc = await getStore().get(accountId);
  const tab = doc?.tab;
  if (!doc || !tab || tab.id !== tabId) return null;
  if (tab.sub) return tab.sub;
  if (Date.now() < subscriptionSafeAt(doc)) return null;
  const sub = await S.openSubscription({ customer: accountId, profile: PROFILES[doc.profile], tabId, limitUnits: tab.limit });
  await tx(accountId, (d) => {
    if (d.tab?.id === tabId) d.tab.sub = sub.id;
  });
  return sub.id;
}

function roundSpec(key: string): { key: string; label: string; units: number } {
  const r = JOB.rounds.find((x) => x.key === key);
  if (!r) throw new L.LedgerError("invalid_request", 400, `Unknown round "${key}".`, { rounds: JOB.rounds.map((x) => x.key) });
  return { key: r.key, label: r.label, units: JOB.round_units };
}

/** One worker asking to start one round. Every round goes through this door, first time or resumed. */
async function order(accountId: string, tabId: string, key: string, label: string, max: number): Promise<L.OrderResult> {
  const { doc, result } = await tx(accountId, (d) => L.orderRound(d, tabId, { key, label, max, now: nowIso() }));
  const p = PROFILES[doc.profile];
  if (result.outcome === "started") {
    await emit(accountId, "round.started", "tab", `${label}: authorized. ${money(max, p).formatted} reserved before any work starts.`, {
      tab: tabId,
      round: key,
      max_units: max,
    });
  } else if (result.outcome === "cut_off") {
    const info = L.cutOffInfo(doc, 0);
    await emit(
      accountId,
      "round.cut_off",
      "tab",
      `${label}: cut off before it started. It needs ${money(max, p).formatted} and the tab has ${money(info?.room ?? 0, p).formatted} of room. Nothing was spent.`,
      { tab: tabId, round: key, needed_units: max, room_units: info?.room ?? 0 },
    );
  }
  return result;
}

export async function runRounds(tabId: string, keys: string[], pace: Pace): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  const specs = keys.map(roundSpec);
  if (specs.length === 0) throw new L.LedgerError("invalid_request", 400, "rounds must list at least one round.");
  // All workers ask at the same moment. The ledger lets in only what fits.
  const results = await Promise.all(specs.map((s) => order(accountId, tabId, s.key, s.label, s.units)));
  for (let i = 0; i < specs.length; i++) {
    if (results[i].outcome === "started") background(driveRound(accountId, tabId, specs[i].key, pace));
  }
  return getState(accountId);
}

const driving = new Set<string>();

/** The seller's worker: does the work in small pours and records each one. */
async function driveRound(accountId: string, tabId: string, key: string, pace: Pace): Promise<void> {
  const id = `${tabId}:${key}`;
  if (driving.has(id)) return;
  driving.add(id);
  try {
    const live = workerInfo().mode === "openai";
    const pourUnits = live ? 40 : PACES[pace].pour_units;
    const pourMs = live ? 0 : PACES[pace].pour_ms;
    const lanes = live ? 5 : 1;
    const listings = buildCatalog(JOB.round_units);
    for (;;) {
      const doc = await getStore().get(accountId);
      const round = doc?.tab?.id === tabId ? doc.tab.rounds.find((r) => r.key === key) : undefined;
      if (!round || round.state !== "running") return;
      if (round.done >= round.max) break;
      const t0 = Date.now();
      // With a live model, several chunks are in flight at once; each records its own pour when it returns.
      const jobs: Promise<void>[] = [];
      let offset = round.done;
      for (let lane = 0; lane < lanes && offset < round.max; lane++) {
        const n = Math.min(pourUnits, round.max - offset);
        const start = offset % listings.length;
        offset += n;
        jobs.push(
          (async () => {
            const items = listings.slice(start, start + n);
            const out = await localizeChunk(key, items);
            const tail = out.outputs.slice(-2).map((o) => ({
              sku: o.sku,
              source: items.find((x) => x.sku === o.sku)?.title ?? "",
              output: o.title,
            }));
            const { result } = await tx(accountId, (d) =>
              L.pour(d, tabId, key, n, {
                sample: tail,
                simulated: out.simulated,
                lastCallRatio: DEFAULTS.last_call_ratio,
                nowMs: Date.now(),
              }),
            );
            if (result.hitLastCall) {
              await emit(accountId, "tab.last_call", "tab", "Last call: the tab has passed 80% of its limit.", { tab: tabId });
            }
          })(),
        );
      }
      await Promise.all(jobs);
      const wait = pourMs - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
    }
    await commitRound(accountId, tabId, key);
  } catch (e) {
    if (!(e instanceof L.LedgerError)) console.error("[tab] round failed:", (e as Error).message);
  } finally {
    driving.delete(id);
  }
}

/** Commits a finished round and records its usage on Stripe's meter, once. */
export async function commitRound(accountId: string, tabId: string, key: string): Promise<void> {
  const { doc, result: round } = await tx(accountId, (d) => L.completeRound(d, tabId, key, nowIso()));
  const p = PROFILES[doc.profile];
  if (!round.meter) {
    await emit(accountId, "round.completed", "tab", `${round.label}: done. ${round.done} listings for ${money(round.done, p).formatted}.`, {
      tab: tabId,
      round: key,
      units: round.done,
    });
    await sendMeter(accountId, tabId, round);
  }
  // A round that came in under its maximum can free enough room for the ones that were waiting.
  if (doc.tab?.id === tabId && doc.tab.state === "open" && doc.tab.rounds.some((r) => r.state === "queued")) {
    await emit(accountId, "round.queued", "tab", "Room freed up under the same limit: the waiting work goes ahead without a new approval.", {
      tab: tabId,
    });
    background(resumeQueued(accountId, tabId, "normal"));
  }
}

async function sendMeter(accountId: string, tabId: string, round: L.RoundRec): Promise<void> {
  if (round.done <= 0) return;
  // Usage only counts inside the tab's subscription, so that has to exist first.
  if (!(await ensureSubscription(accountId, tabId))) return;
  const identifier = `${tabId}_${round.key}`;
  await S.recordUsage({ customer: accountId, units: round.done, identifier });
  await tx(accountId, (d) => L.markMeterSent(d, tabId, round.key, identifier, nowIso()));
  await emit(accountId, "stripe.meter_event", "stripe", `Stripe meter event sent: ${round.done} listings (${identifier}).`, {
    identifier,
    units: round.done,
  });
}

export async function approveTab(
  tabId: string,
  args: { limit?: number; option?: "exact" | "buffer"; version: number },
  pace: Pace,
): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  let from = 0;
  const { doc, result } = await tx(accountId, (d) => {
    const info = L.cutOffInfo(d, DEFAULTS.buffer_units);
    from = d.tab?.limit ?? 0;
    let limit = args.limit;
    if (limit === undefined && info) limit = args.option === "buffer" ? (info.buffer_limit ?? info.min_limit) : info.min_limit;
    return L.approve(d, tabId, { limit: limit ?? 0, version: args.version, now: nowIso() });
  });
  const p = PROFILES[doc.profile];
  await emit(
    accountId,
    "tab.approved",
    "tab",
    `Buyer approved another round: limit raised from ${money(from, p).formatted} to ${money(result.tab.limit, p).formatted}. No new payment.`,
    { tab: tabId, from_units: from, to_units: result.tab.limit },
  );
  if (result.queued.length) {
    await emit(accountId, "round.queued", "tab", `Waiting work resumes: ${result.queued.join(", ")}.`, { tab: tabId, rounds: result.queued });
  }
  background(resumeQueued(accountId, tabId, pace));
  return getState(accountId);
}

async function resumeQueued(accountId: string, tabId: string, pace: Pace): Promise<void> {
  const doc = await getStore().get(accountId);
  if (!doc) return;
  const queued = L.queuedRounds(doc, tabId);
  const results = await Promise.all(queued.map((r) => order(accountId, tabId, r.key, r.label, r.max)));
  await Promise.all(
    queued.map((r, i) => (results[i].outcome === "started" ? driveRound(accountId, tabId, r.key, pace) : Promise.resolve())),
  );
}

export async function closeTab(tabId: string): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  const { doc, result: tab } = await tx(accountId, (d) => L.requestClose(d, tabId, nowIso()));
  const p = PROFILES[doc.profile];
  await emit(
    accountId,
    "tab.closing",
    "tab",
    `Close out: ${money(tab.spent, p).formatted} used, ${money(tab.limit - tab.spent, p).formatted} released back to the balance. Settling on Stripe.`,
    { tab: tabId, used_units: tab.spent, released_units: tab.limit - tab.spent },
  );
  background(settleLoop(accountId));
  return view(doc);
}

export async function voidTab(tabId: string): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  const { doc, result: tab } = await tx(accountId, (d) => L.voidTab(d, tabId, nowIso()));
  if (tab.sub) await S.cancelSubscription(tab.sub);
  await emit(accountId, "tab.voided", "tab", `Tab voided. ${money(tab.limit, PROFILES[doc.profile]).formatted} released.`, { tab: tabId });
  return view(doc);
}

// ---------------------------------------------------------------------------
// Settlement: the check
// ---------------------------------------------------------------------------

const SETTLE_LOCK_MS = 20_000;
/** How long to wait for Stripe to finish adding up meter events before billing anyway. */
const SETTLE_WAIT_MS = 150_000;

async function settleLoop(accountId: string): Promise<void> {
  for (let i = 0; i < 90; i++) {
    const done = await settleStep(accountId);
    if (done) return;
    await sleep(2000);
  }
}

/**
 * One step of settlement. Safe to call from anywhere, any number of times: a short lock
 * in the ledger lets one caller through, and every Stripe call in it can be repeated.
 * Returns true when there is nothing left to settle.
 */
async function settleStep(accountId: string): Promise<boolean> {
  const cur = await getStore().get(accountId);
  const tab = cur?.tab;
  if (!cur || !tab || tab.state !== "closing" || !tab.check) return true;
  const now = Date.now();
  if (tab.check.lock && now - tab.check.lock < SETTLE_LOCK_MS) return false;
  let claimed = false;
  await tx(accountId, (d) => {
    const c = d.tab?.id === tab.id && d.tab.state === "closing" ? d.tab.check : undefined;
    if (c && !(c.lock && now - c.lock < SETTLE_LOCK_MS)) {
      c.lock = now;
      claimed = true;
    }
  });
  if (!claimed) return false;

  const p = PROFILES[cur.profile];
  const unlock = (patch: Partial<L.CheckRec> = {}) =>
    tx(accountId, (d) => L.updateCheck(d, tab.id, { ...patch, lock: undefined })).catch(() => null);
  try {
    // Nothing used: end the subscription, nothing to bill.
    if (tab.spent === 0) {
      if (tab.sub) await S.cancelSubscription(tab.sub);
      await finish(accountId, tab, p, { status: "settled", credits_applied_minor: 0, amount_due_minor: 0 });
      return true;
    }
    const sub = tab.sub ?? (await ensureSubscription(accountId, tab.id));
    if (!sub) {
      await unlock();
      return false;
    }
    // Every finished round must be on the meter before the invoice is cut.
    for (const r of tab.rounds) if (r.state === "done" && !r.meter) await sendMeter(accountId, tab.id, r);

    const seen = await S.usageSeen({ customer: accountId, subscription: sub });
    const waited = now - Date.parse(tab.check.started_at);
    if (seen < tab.spent && waited < SETTLE_WAIT_MS) {
      await unlock({ seen_units: seen });
      return false;
    }
    const inv = await S.settleSubscription(sub);
    await finish(accountId, tab, p, {
      status: "settled",
      seen_units: seen,
      credits_applied_minor: inv?.credits_applied_minor,
      amount_due_minor: inv?.amount_due_minor,
      invoice: inv ? { id: inv.id, status: inv.status, hosted_url: inv.hosted_url, pdf_url: inv.pdf_url } : undefined,
      error:
        seen < tab.spent
          ? `Stripe had added up ${seen} of ${tab.spent} listings when the invoice was cut. The ledger total is the correct one.`
          : undefined,
    });
    return true;
  } catch (e) {
    await unlock({ error: (e as Error).message });
    return false;
  }
}

async function finish(accountId: string, tab: L.TabRec, p: (typeof PROFILES)[ProfileId], patch: Partial<L.CheckRec>): Promise<void> {
  const at = nowIso();
  const { result } = await tx(accountId, (d) => L.finishClose(d, tab.id, { ...patch, settled_at: at, lock: undefined }, at));
  if (!result) return;
  if (patch.invoice) {
    await emit(
      accountId,
      "check.settled",
      "stripe",
      `Stripe invoice ${patch.invoice.id} is ${patch.invoice.status}: ${money(tab.spent, p).formatted} of usage, credits applied, ${fromMinor(patch.amount_due_minor ?? 0, p.id).formatted} due.`,
      { invoice: patch.invoice.id, status: patch.invoice.status },
    );
  }
  await emit(accountId, "tab.closed", "tab", `Tab closed. ${money(tab.spent, p).formatted} used of a ${money(tab.limit, p).formatted} limit.`, {
    tab: tab.id,
  });
}

/**
 * Called on every state read while a tab is live. Picks up anything a stopped process
 * left behind: a round whose worker went quiet, an approved round nobody restarted,
 * usage not yet on the meter, a close that has not settled.
 */
async function nudge(doc: L.Doc): Promise<void> {
  const tab = doc.tab;
  if (!tab) return;
  const now = Date.now();
  if (tab.state === "closing") {
    await settleStep(doc.id);
    return;
  }
  if (!tab.sub && now >= subscriptionSafeAt(doc) && now - Date.parse(tab.opened_at) > 3000) {
    background(ensureSubscription(doc.id, tab.id));
  }
  for (const r of tab.rounds) {
    const quiet = now - (r.hb ?? Date.parse(r.started_at ?? tab.opened_at));
    if (r.state === "running" && quiet > 6000 && !driving.has(`${tab.id}:${r.key}`)) {
      background(driveRound(doc.id, tab.id, r.key, "normal"));
    } else if (r.state === "done" && !r.meter && r.completed_at && now - Date.parse(r.completed_at) > 5000) {
      background(sendMeter(doc.id, tab.id, r).catch(() => undefined));
    }
  }
  if (tab.state === "open" && tab.rounds.some((r) => r.state === "queued" && now - (r.hb ?? 0) > 4000)) {
    background(resumeQueued(doc.id, tab.id, "normal"));
  }
}

// ---------------------------------------------------------------------------
// The comparison, the Stripe read, webhooks
// ---------------------------------------------------------------------------

export async function naiveRun(accountId: string, limit: number, keys: string[]) {
  const doc = await loadDoc(accountId);
  const p = PROFILES[doc.profile];
  const r = L.naiveRun(limit, keys.map(roundSpec));
  return {
    mode: "naive" as const,
    limit: money(r.limit, p),
    spent: money(r.spent, p),
    over_limit: money(r.over_limit, p),
    rounds: r.rounds,
    timeline: r.timeline,
  };
}

export async function stripeTrace(accountId: string) {
  const doc = await loadDoc(accountId);
  const [t, dash, cat] = await Promise.all([S.trace(accountId), dashboard(), S.getCatalog()]);
  return {
    customer: { id: accountId, url: `${dash}/customers/${accountId}` },
    meter: { id: cat.meter, event_name: cat.meter_event, url: `${dash}/billing/meters/${cat.meter}` },
    credit_balance: t.credit_balance_minor === null ? null : fromMinor(t.credit_balance_minor, doc.profile),
    credit_grants: t.credit_grants.map((g) => ({ ...g, amount: fromMinor(g.amount_minor, doc.profile), url: `${dash}/billing/credits/${g.id}` })),
    subscriptions: t.subscriptions.map((s) => ({ ...s, url: `${dash}/subscriptions/${s.id}` })),
    invoices: t.invoices.map((i) => ({ ...i, url: `${dash}/invoices/${i.id}` })),
  };
}

/** Handles a verified Stripe webhook. Each one leaves a line in the buyer's feed. */
export async function handleWebhook(event: { id: string; type: string; data: { object: any } }): Promise<void> {
  const obj = event.data.object ?? {};
  const customer: string | null = typeof obj.customer === "string" ? obj.customer : (obj.customer?.id ?? null);
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    if (obj.metadata?.app !== "tab" || !customer) return;
    await emit(customer, "stripe.webhook", "webhook", `Webhook ${event.type} received for ${obj.id}.`, {
      event: event.id,
      event_type: event.type,
    });
    await fulfilCheckout(obj.id, "webhook");
    return;
  }
  if (!customer) return;
  if (!(await getStore().get(customer))) return; // not one of ours
  const notes: Record<string, string> = {
    "invoice.finalized": `Webhook invoice.finalized: ${obj.id}.`,
    "invoice.paid": `Webhook invoice.paid: ${obj.id} settled.`,
    "customer.subscription.created": `Webhook customer.subscription.created: ${obj.id}.`,
    "customer.subscription.deleted": `Webhook customer.subscription.deleted: ${obj.id} ended.`,
    "billing.alert.triggered": "Webhook billing.alert.triggered.",
  };
  const note = notes[event.type];
  if (note) await emit(customer, "stripe.webhook", "webhook", note, { event: event.id, event_type: event.type });
}

// ---------------------------------------------------------------------------
// Seller API: what a seller's own workers call
// ---------------------------------------------------------------------------

export async function authorizeRound(tabId: string, key: string, maxUnits: number, label?: string) {
  const accountId = await accountOfTab(tabId);
  const result = await order(accountId, tabId, key, label?.slice(0, 60) || key, maxUnits);
  return { accountId, result };
}

export async function recordPour(tabId: string, key: string, units: number): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  await tx(accountId, (d) => L.pour(d, tabId, key, units, { lastCallRatio: DEFAULTS.last_call_ratio, nowMs: Date.now() }));
  return getState(accountId);
}

export async function completeRound(tabId: string, key: string): Promise<AccountState> {
  const accountId = await accountOfTab(tabId);
  await commitRound(accountId, tabId, key);
  return getState(accountId);
}

/** For error bodies: turns unit counts in a ledger error into money in the buyer's currency. */
export async function errorDetails(accountId: string | null, details: Record<string, unknown>): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { ...details };
  if (!accountId) return out;
  const doc = await getStore().get(accountId).catch(() => null);
  if (!doc) return out;
  const p = PROFILES[doc.profile];
  for (const [k, v] of Object.entries(details)) {
    if (k.endsWith("_units") && typeof v === "number") out[k.slice(0, -6)] = money(v, p);
  }
  return out;
}

export { accountOfTab };
export const verify = S.verifyWebhook;
