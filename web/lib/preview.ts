// PREVIEW DATA — a labelled mock.
//
// This file imitates the SOLISTAIR API in the browser so the dashboard can be seen and
// designed without the backend. It makes no Stripe calls and keeps no real ledger:
// every id it produces contains "preview", and the UI shows a "Preview data" badge
// whenever it is in use. Set NEXT_PUBLIC_SOLISTAIR_API_URL to talk to the real API.

import { ApiFailure, type ApproveBody, type NaiveRun, type TabApi, type TabConfig } from "./contract";
import { money } from "./money";
import type { AccountState, BuyerProfile, Check, FeedEvent, ProfileId, Round, RoundState, Tab, TabState } from "./types";

const KEY = "solistair.preview.v1";
const POUR_UNITS = 8;
const POUR_MS = 110;
const SETTLE_MS = 4200;
const BUFFER_UNITS = 100;

const SEEDS = [
  { id: "us", country: "US", country_name: "United States", city: "Austin", currency: "usd", locale: "en-US", buyer_name: "Juniper & Vine Skincare", unit_price_minor: "0.5", test_card: "4242 4242 4242 4242" },
  { id: "gb", country: "GB", country_name: "United Kingdom", city: "London", currency: "gbp", locale: "en-GB", buyer_name: "Hollis & Reed Outfitters", unit_price_minor: "0.4", test_card: "4000 0082 6000 0000" },
  { id: "sg", country: "SG", country_name: "Singapore", city: "Singapore", currency: "sgd", locale: "en-SG", buyer_name: "Tembusu Home", unit_price_minor: "0.65", test_card: "4000 0070 2000 0003" },
] as const;

const DEFAULTS = { profile: "us" as ProfileId, limit_units: 600, rounds: ["es", "fr"], pack_units: 1000 };

const PROFILES: BuyerProfile[] = SEEDS.map((s) => ({
  ...s,
  unit_price: money(1, s),
  pack: money(DEFAULTS.pack_units, s),
}));

const ROUNDS = [
  { key: "es", label: "Spanish" },
  { key: "fr", label: "French" },
  { key: "de", label: "German" },
  { key: "ja", label: "Japanese" },
  { key: "pt", label: "Portuguese" },
  { key: "it", label: "Italian" },
];
const ROUND_UNITS = 400;

const SOURCES = [
  { sku: "JV-0142", source: "Overnight barrier cream with oat lipids" },
  { sku: "JV-0388", source: "Vitamin C brightening serum, 30 ml" },
  { sku: "JV-0271", source: "Fragrance-free daily mineral sunscreen" },
];
const OUTPUTS: Record<string, string[]> = {
  es: ["Crema barrera nocturna con lípidos de avena", "Sérum iluminador con vitamina C, 30 ml", "Protector solar mineral diario sin perfume"],
  fr: ["Crème barrière de nuit aux lipides d'avoine", "Sérum éclat à la vitamine C, 30 ml", "Écran solaire minéral quotidien sans parfum"],
  de: ["Barrierecreme für die Nacht mit Haferlipiden", "Aufhellendes Vitamin-C-Serum, 30 ml", "Parfümfreier mineralischer Sonnenschutz"],
  ja: ["オーツ脂質配合ナイトバリアクリーム", "ビタミンC ブライトニングセラム 30ml", "無香料デイリーミネラル日焼け止め"],
  pt: ["Creme barreira noturno com lípidos de aveia", "Sérum iluminador com vitamina C, 30 ml", "Protetor solar mineral diário sem perfume"],
  it: ["Crema barriera notte con lipidi d'avena", "Siero illuminante alla vitamina C, 30 ml", "Protezione solare minerale senza profumo"],
};

export const PREVIEW_CONFIG: TabConfig = {
  seller: { name: "Lipi", city: "Bengaluru", country: "IN", service: "AI localization of product listings, sold by the listing" },
  profiles: PROFILES,
  job: {
    id: "catalog-localization",
    title: "Localize a 400-listing product catalog",
    unit_label: "listing",
    rounds: ROUNDS.map((r) => ({ ...r, units: ROUND_UNITS })),
  },
  defaults: DEFAULTS,
  vocabulary: {},
};

// ---------------------------------------------------------------------------
// Stored state
// ---------------------------------------------------------------------------

interface PRound {
  key: string;
  label: string;
  state: RoundState;
  max: number;
  starts: number;
  started_at?: number;
  completed_at?: number;
  queued_at?: number;
}
interface PTab {
  id: string;
  label: string;
  state: TabState;
  version: number;
  limit: number;
  spent: number;
  lastCall: boolean;
  rounds: PRound[];
  approvals: { at: number; from: number; to: number }[];
  opened_at: number;
  closing_at?: number;
  closed_at?: number;
  invoice?: string;
}
interface Db {
  account: { id: string; profile: ProfileId; created_at: number } | null;
  funding: { session: string; grant: string; units: number; at: number }[];
  tab: PTab | null;
  history: PTab[];
  feed: FeedEvent[];
  seq: number;
}

const empty = (): Db => ({ account: null, funding: [], tab: null, history: [], feed: [], seq: 0 });

function load(): Db {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Db;
  } catch {
    /* unreadable storage: start clean */
  }
  return empty();
}
function save(db: Db) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage unavailable: state lasts for this call only */
  }
}

const rid = (n = 10) => Array.from({ length: n }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join("");

function log(db: Db, type: string, source: FeedEvent["source"], message: string, data?: Record<string, unknown>, at = Date.now()) {
  db.seq += 1;
  db.feed.unshift({ id: `evt_preview_${db.seq}`, at: new Date(at).toISOString(), type, source, message, data });
  if (db.feed.length > 80) db.feed.length = 80;
}

const reserved = (t: PTab) => t.rounds.filter((r) => r.state === "running").reduce((n, r) => n + r.max, 0);
const room = (t: PTab) => t.limit - t.spent - reserved(t);
const doneUnits = (r: PRound, now: number) =>
  r.state === "done" ? r.max : r.state === "running" && r.started_at ? Math.min(r.max, Math.floor((now - r.started_at) / POUR_MS) * POUR_UNITS) : 0;

function start(db: Db, t: PTab, r: PRound, now: number) {
  r.state = "running";
  r.starts += 1;
  r.started_at = now;
  log(db, "round.started", "tab", `${r.label} round authorized: ${r.max} units reserved`, { round: r.key }, now);
}

/** Moves time-driven work forward. Called on every read and write. */
function advance(db: Db, now = Date.now()) {
  const t = db.tab;
  if (!t) return;

  for (const r of t.rounds) {
    if (r.state === "running" && r.started_at && doneUnits(r, now) >= r.max) {
      const at = r.started_at + Math.ceil(r.max / POUR_UNITS) * POUR_MS;
      r.state = "done";
      r.completed_at = at;
      t.spent += r.max;
      log(db, "round.completed", "tab", `${r.label} round finished: ${r.max} units committed`, { round: r.key }, at);
      log(db, "stripe.meter_event", "stripe", `Preview: ${r.max} units would be recorded on Stripe's meter`, { round: r.key, preview: true }, at + 1);
      if (!t.lastCall && t.spent / t.limit > 0.8) {
        t.lastCall = true;
        log(db, "tab.last_call", "tab", "Last call: spending passed 80% of the limit", undefined, at + 2);
      }
    }
  }

  for (const r of t.rounds) {
    if (r.state === "queued" && r.queued_at && now - r.queued_at > 600 && room(t) >= r.max) start(db, t, r, now);
  }
  t.lastCall = t.spent / t.limit > 0.8 || (t.lastCall && t.spent / t.limit > 0.8);

  if (t.state === "cut_off" && !t.rounds.some((r) => r.state === "cut_off")) t.state = "open";

  if (t.state === "closing" && t.closing_at && now - t.closing_at > SETTLE_MS) {
    t.state = "closed";
    t.closed_at = t.closing_at + SETTLE_MS;
    t.invoice = `in_preview_${rid(8)}`;
    log(db, "check.settled", "stripe", "Preview: invoice would be finalized with credits applied", { preview: true }, t.closed_at);
    log(db, "tab.closed", "tab", `Tab closed: ${t.spent} units used, ${t.limit - t.spent} released`, undefined, t.closed_at + 1);
    db.history.unshift(t);
    db.tab = null;
  }
}

// ---------------------------------------------------------------------------
// Stored state -> AccountState
// ---------------------------------------------------------------------------

function profileOf(db: Db): BuyerProfile {
  return PROFILES.find((p) => p.id === db.account?.profile) ?? PROFILES[0];
}

function toTab(t: PTab, p: BuyerProfile, availableOutside: number, now: number): Tab {
  const m = (n: number) => money(n, p);
  const rounds: Round[] = t.rounds.map((r) => {
    const d = doneUnits(r, now);
    const shown = Math.min(3, Math.ceil((d / r.max) * 3));
    return {
      key: r.key,
      label: r.label,
      state: r.state,
      max: m(r.max),
      done: m(d),
      starts: r.starts,
      started_at: r.started_at ? new Date(r.started_at).toISOString() : undefined,
      completed_at: r.completed_at ? new Date(r.completed_at).toISOString() : undefined,
      sample: SOURCES.slice(0, shown).map((s, i) => ({ sku: s.sku, source: s.source, output: (OUTPUTS[r.key] ?? [])[i] ?? s.source })),
      simulated: true,
      stripe_meter_event: r.state === "done" && r.completed_at ? { identifier: `preview_${t.id}_${r.key}`, sent_at: new Date(r.completed_at).toISOString() } : undefined,
    };
  });

  const refused = t.rounds.find((r) => r.state === "cut_off");
  let cut_off: Tab["cut_off"];
  if (refused) {
    const rm = room(t);
    const minLimit = t.limit + (refused.max - rm);
    cut_off = {
      round_key: refused.key,
      round_label: refused.label,
      needed: m(refused.max),
      room: m(rm),
      min_limit: m(minLimit),
      available_outside_tab: m(availableOutside),
      payment_needed: m(Math.max(0, minLimit - t.limit - availableOutside)),
      options: [
        { id: "exact", limit: m(minLimit), label: `Raise to ${m(minLimit).formatted}` },
        { id: "buffer", limit: m(minLimit + BUFFER_UNITS), label: `Raise to ${m(minLimit + BUFFER_UNITS).formatted}` },
      ],
    };
  }

  let check: Check | undefined;
  if (t.state === "closing" || t.state === "closed") {
    const settled = t.state === "closed";
    const progress = t.closing_at ? Math.min(1, (now - t.closing_at) / SETTLE_MS) : 1;
    check = {
      status: settled ? "settled" : "settling",
      used: m(t.spent),
      released: m(t.limit - t.spent),
      credits_applied: settled ? m(t.spent) : undefined,
      amount_due: settled ? m(0) : undefined,
      stripe_units_seen: settled ? t.spent : Math.floor(t.spent * progress),
      stripe_invoice: settled && t.invoice ? { id: t.invoice, status: "paid", dashboard_url: "" } : undefined,
      settled_at: t.closed_at ? new Date(t.closed_at).toISOString() : undefined,
    };
  }

  return {
    id: t.id,
    label: t.label,
    state: t.state,
    version: t.version,
    limit: m(t.limit),
    spent: m(t.spent),
    reserved: m(reserved(t)),
    room: m(room(t)),
    last_call: t.spent / t.limit > 0.8,
    rounds,
    approvals: t.approvals.map((a) => ({ at: new Date(a.at).toISOString(), from: m(a.from), to: m(a.to), payment_required: false as const })),
    cut_off,
    check,
    opened_at: new Date(t.opened_at).toISOString(),
    closed_at: t.closed_at ? new Date(t.closed_at).toISOString() : undefined,
    stripe: {},
  };
}

function toState(db: Db, now = Date.now()): AccountState {
  if (!db.account) throw new ApiFailure(404, "not_found", "No buyer has been created in this preview yet.");
  const p = profileOf(db);
  const m = (n: number) => money(n, p);
  const funded = db.funding.reduce((n, f) => n + f.units, 0);
  const spent = db.history.reduce((n, t) => n + t.spent, 0) + (db.tab?.spent ?? 0);
  const held = db.tab ? db.tab.limit - db.tab.spent : 0;
  const available = funded - spent - held;
  const busy = !!db.tab && (db.tab.state === "closing" || db.tab.rounds.some((r) => r.state === "running" || r.state === "queued"));
  return {
    account: { id: db.account.id, profile: p, created_at: new Date(db.account.created_at).toISOString() },
    balance: { funded: m(funded), spent: m(spent), held: m(held), available: m(available), payments: db.funding.length },
    funding: db.funding.map((f) => ({ checkout_session: f.session, credit_grant: f.grant, amount: m(f.units), at: new Date(f.at).toISOString(), via: "test" as const })),
    tab: db.tab ? toTab(db.tab, p, available, now) : null,
    history: db.history.map((t) => toTab(t, p, available, now)),
    feed: db.feed,
    stripe: { customer: db.account.id, customer_url: "" },
    poll_ms: busy ? 250 : 4000,
    server_time: new Date(now).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// The API, imitated
// ---------------------------------------------------------------------------

function tx<T>(fn: (db: Db) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    window.setTimeout(() => {
      try {
        const db = load();
        advance(db);
        const out = fn(db);
        save(db);
        resolve(out);
      } catch (e) {
        reject(e);
      }
    }, 90);
  });
}

function tabById(db: Db, id: string): PTab {
  if (db.tab?.id === id) return db.tab;
  throw new ApiFailure(404, "not_found", "That tab is not open in this preview.");
}

export function resetPreview() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}

export const previewApi: TabApi = {
  mode: "preview",

  health: async () => ({ ok: true, mode: "preview", store: "browser", worker: { mode: "simulated" }, seller_country: "IN", webhook_configured: false }),
  config: async () => PREVIEW_CONFIG,

  createAccount: (profile) =>
    tx((db) => {
      const fresh = empty();
      Object.assign(db, fresh);
      db.account = { id: `cus_preview_${rid(8)}`, profile, created_at: Date.now() };
      const p = profileOf(db);
      log(db, "account.created", "tab", `Buyer created: ${p.buyer_name}, ${p.city}`);
      return toState(db);
    }),

  getAccount: (account) =>
    tx((db) => {
      if (!db.account || db.account.id !== account) throw new ApiFailure(404, "not_found", "No such buyer in this preview.");
      return toState(db);
    }),

  getByTab: (tab) =>
    tx((db) => {
      const inHistory = db.history.some((t) => t.id === tab);
      if (db.tab?.id !== tab && !inHistory) throw new ApiFailure(404, "not_found", "That tab does not exist in this preview.");
      return toState(db);
    }),

  topup: (account) =>
    tx((db) => {
      if (!db.account || db.account.id !== account) throw new ApiFailure(404, "not_found", "No such buyer in this preview.");
      const p = profileOf(db);
      const session = `cs_preview_${rid(10)}`;
      log(db, "topup.started", "stripe", "Preview: a Checkout session would be created here", { preview: true });
      db.funding.push({ session, grant: `credgr_preview_${rid(8)}`, units: DEFAULTS.pack_units, at: Date.now() });
      log(db, "funding.confirmed", "stripe", `Preview: pack credited, ${p.pack.formatted} for ${DEFAULTS.pack_units} units`, { via: "test", preview: true });
      return { state: toState(db), checkout_session: session };
    }),

  openTab: (account, limitUnits, label) =>
    tx((db) => {
      if (!db.account || db.account.id !== account) throw new ApiFailure(404, "not_found", "No such buyer in this preview.");
      if (db.tab) throw new ApiFailure(409, "tab_already_open", "A tab is already open for this buyer.");
      const s = toState(db);
      if (limitUnits > s.balance.available.units) {
        const p = profileOf(db);
        throw new ApiFailure(402, "insufficient_funds", "The limit is more than the prepaid balance.", {
          available: s.balance.available,
          needed: money(limitUnits, p),
          shortfall: money(limitUnits - s.balance.available.units, p),
        });
      }
      db.tab = { id: `tab_preview_${rid(8)}`, label: label || PREVIEW_CONFIG.job.title, state: "open", version: 1, limit: limitUnits, spent: 0, lastCall: false, rounds: [], approvals: [], opened_at: Date.now() };
      log(db, "tab.opened", "tab", `Tab opened: ${money(limitUnits, profileOf(db)).formatted} held as the limit`);
      return toState(db);
    }),

  run: (tab, rounds) =>
    tx((db) => {
      const t = tabById(db, tab);
      if (t.state !== "open" && t.state !== "cut_off") throw new ApiFailure(409, "tab_not_open", "This tab is not open.");
      const now = Date.now();
      for (const key of rounds) {
        const def = ROUNDS.find((r) => r.key === key);
        if (!def) throw new ApiFailure(400, "invalid_request", `Unknown round "${key}".`);
        if (t.rounds.some((r) => r.key === key)) continue; // ordered before: retries are safe
        const r: PRound = { key, label: def.label, state: "queued", max: ROUND_UNITS, starts: 0 };
        t.rounds.push(r);
        if (room(t) >= r.max) {
          start(db, t, r, now);
        } else {
          r.state = "cut_off";
          t.state = "cut_off";
          log(db, "round.cut_off", "tab", `${r.label} round refused before starting: needs ${r.max} units, ${room(t)} left under the limit`, { round: key }, now + 1);
        }
      }
      return toState(db);
    }),

  approve: (tab, body: ApproveBody) =>
    tx((db) => {
      const t = tabById(db, tab);
      const refused = t.rounds.find((r) => r.state === "cut_off");
      if (t.state !== "cut_off" || !refused) throw new ApiFailure(409, "tab_not_cut_off", "This tab is not waiting for an approval.");
      if (body.version !== t.version) throw new ApiFailure(409, "version_conflict", "The limit was already changed. Showing the latest.");
      const minLimit = t.limit + (refused.max - room(t));
      const next = "limit_units" in body ? body.limit_units : body.option === "buffer" ? minLimit + BUFFER_UNITS : minLimit;
      const s = toState(db);
      const extra = next - t.limit;
      if (extra > s.balance.available.units) {
        throw new ApiFailure(402, "funding_required", "The new limit needs more than the buyer has prepaid.", {
          shortfall: money(extra - s.balance.available.units, profileOf(db)),
        });
      }
      if (next < minLimit) throw new ApiFailure(400, "invalid_request", "That limit is still too low for the refused round.");
      const p = profileOf(db);
      t.approvals.push({ at: Date.now(), from: t.limit, to: next });
      log(db, "tab.approved", "tab", `Another round: limit raised from ${money(t.limit, p).formatted} to ${money(next, p).formatted}, no card payment`);
      t.limit = next;
      t.version += 1;
      t.state = "open";
      for (const r of t.rounds) {
        if (r.state === "cut_off") {
          r.state = "queued";
          r.queued_at = Date.now();
          log(db, "round.queued", "tab", `${r.label} round approved and will resume`, { round: r.key });
        }
      }
      return toState(db);
    }),

  close: (tab) =>
    tx((db) => {
      const t = tabById(db, tab);
      if (t.rounds.some((r) => r.state === "running" || r.state === "queued")) throw new ApiFailure(409, "work_in_progress", "A round is still running. Close out when it finishes.");
      t.rounds = t.rounds.filter((r) => r.state !== "cut_off");
      t.state = "closing";
      t.closing_at = Date.now();
      log(db, "tab.closing", "tab", "Close out requested: settling usage");
      return toState(db);
    }),

  naive: (account, limitUnits, rounds) =>
    tx((db): NaiveRun => {
      if (!db.account || db.account.id !== account) throw new ApiFailure(404, "not_found", "No such buyer in this preview.");
      const p = profileOf(db);
      const defs = rounds.map((k) => ROUNDS.find((r) => r.key === k)).filter((r): r is (typeof ROUNDS)[number] => !!r);
      const spent = defs.length * ROUND_UNITS;
      const timeline: NaiveRun["timeline"] = [];
      defs.forEach((r, i) => timeline.push({ t_ms: i * 2, event: "round.checked", round: r.key, room_seen: limitUnits }));
      defs.forEach((r, i) => timeline.push({ t_ms: 6 + i * 2, event: "round.started", round: r.key }));
      defs.forEach((r, i) => timeline.push({ t_ms: 5500 + i * 40, event: "round.completed", round: r.key, spent_after: (i + 1) * ROUND_UNITS }));
      return {
        mode: "naive",
        limit: money(limitUnits, p),
        spent: money(spent, p),
        over_limit: money(Math.max(0, spent - limitUnits), p),
        rounds: defs.map((r) => ({ key: r.key, label: r.label, started: true, units: ROUND_UNITS })),
        timeline,
      };
    }),
};
