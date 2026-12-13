// The Tab ledger: pure functions over one buyer's document. No I/O here.
// Every function either changes the document and returns a result, or throws
// a LedgerError and leaves the document untouched by the caller's transaction.
//
// All amounts are whole units of work.
//
//   available = funded - spent - held          (the buyer's balance)
//   room      = limit  - spent - reserved      (one tab)
//
// "held" is permission the buyer gave a job but that the job has not used yet.
// "reserved" is the unfinished part of rounds that are running right now.

import type { ProfileId, RoundState, TabState } from "./types.js";

export interface RoundRec {
  key: string;
  label: string;
  state: RoundState;
  max: number;
  done: number;
  starts: number;
  started_at?: string;
  completed_at?: string;
  sample: { sku: string; source: string; output: string }[];
  simulated: boolean;
  meter?: { identifier: string; sent_at: string };
  /** Last sign of life from the worker on this round, in epoch milliseconds. */
  hb?: number;
}

export interface CheckRec {
  status: "settling" | "settled" | "failed";
  used: number;
  released: number;
  started_at: string;
  seen_units?: number;
  credits_applied_minor?: number;
  amount_due_minor?: number;
  invoice?: { id: string; status: string; hosted_url?: string; pdf_url?: string };
  settled_at?: string;
  error?: string;
  /** Held briefly by whichever request is settling, in epoch milliseconds. */
  lock?: number;
}

export interface TabRec {
  id: string;
  label: string;
  state: TabState;
  version: number;
  limit: number;
  spent: number;
  last_call: boolean;
  rounds: RoundRec[];
  approvals: { at: string; from: number; to: number }[];
  opened_at: string;
  closed_at?: string;
  sub?: string;
  check?: CheckRec;
}

export interface FundingRec {
  session: string;
  grant: string;
  units: number;
  at: string;
  via: "webhook" | "return" | "test";
}

export interface Doc {
  /** Version for compare-and-set. */
  v: number;
  id: string;
  profile: ProfileId;
  created_at: string;
  funding: FundingRec[];
  /** Finished work on tabs that are already closed. */
  spent_closed: number;
  tab: TabRec | null;
  history: TabRec[];
}

export class LedgerError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const HISTORY_KEEP = 6;
const SAMPLE_KEEP = 6;

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export function newDoc(id: string, profile: ProfileId, now: string): Doc {
  return { v: 0, id, profile, created_at: now, funding: [], spent_closed: 0, tab: null, history: [] };
}

/** Unfinished part of the rounds that are running: units a tab has promised but not yet spent. */
export function reserved(tab: TabRec): number {
  return tab.rounds.filter((r) => r.state === "running").reduce((n, r) => n + (r.max - r.done), 0);
}

export function room(tab: TabRec): number {
  return tab.limit - tab.spent - reserved(tab);
}

function holds(tab: TabRec | null): boolean {
  return !!tab && (tab.state === "open" || tab.state === "cut_off");
}

export function balance(doc: Doc) {
  const funded = doc.funding.reduce((n, f) => n + f.units, 0);
  const tab = doc.tab;
  const spent = doc.spent_closed + (tab ? tab.spent : 0);
  const held = tab && holds(tab) ? tab.limit - tab.spent : 0;
  return { funded, spent, held, available: funded - spent - held, payments: doc.funding.length };
}

/** What the buyer has to decide while rounds are cut off. Null when nothing is waiting. */
export function cutOffInfo(doc: Doc, bufferUnits: number) {
  const tab = doc.tab;
  if (!tab || tab.state !== "cut_off") return null;
  const waiting = tab.rounds.filter((r) => r.state === "cut_off");
  if (waiting.length === 0) return null;
  const needed = waiting.reduce((n, r) => n + r.max, 0);
  const have = room(tab);
  const gap = Math.max(0, needed - have);
  const available = balance(doc).available;
  const minLimit = tab.limit + gap;
  const paymentNeeded = Math.max(0, gap - available);
  const bufferLimit = tab.limit + Math.min(gap + bufferUnits, Math.max(gap, available));
  return {
    round_keys: waiting.map((r) => r.key),
    round_key: waiting[0].key,
    round_label: waiting.map((r) => r.label).join(", "),
    needed,
    room: have,
    min_limit: minLimit,
    available_outside_tab: available,
    payment_needed: paymentNeeded,
    buffer_limit: bufferLimit > minLimit ? bufferLimit : null,
  };
}

function requireTab(doc: Doc, tabId: string): TabRec {
  const tab = doc.tab;
  if (!tab || tab.id !== tabId) {
    const old = doc.history.find((t) => t.id === tabId);
    if (old) throw new LedgerError("tab_not_open", 409, `This tab is ${old.state}.`, { state: old.state });
    throw new LedgerError("not_found", 404, "No such tab.");
  }
  return tab;
}

function isWholePositive(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n > 0;
}

// ---------------------------------------------------------------------------
// Funding
// ---------------------------------------------------------------------------

/** Records a paid pack. Safe to call twice for the same Checkout session: the second call changes nothing. */
export function addFunding(doc: Doc, rec: FundingRec): { added: boolean } {
  if (doc.funding.some((f) => f.session === rec.session)) return { added: false };
  if (!isWholePositive(rec.units)) {
    throw new LedgerError("invalid_request", 400, "A pack must be a whole number of units above zero.");
  }
  doc.funding.push(rec);
  return { added: true };
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

export function openTab(doc: Doc, args: { id: string; limit: number; label: string; now: string }): TabRec {
  if (doc.tab) {
    throw new LedgerError("tab_already_open", 409, "This buyer already has a tab in progress.", { tab: doc.tab.id });
  }
  if (!isWholePositive(args.limit)) {
    throw new LedgerError("invalid_request", 400, "limit_units must be a whole number above zero.");
  }
  const { available } = balance(doc);
  if (args.limit > available) {
    throw new LedgerError("insufficient_funds", 402, "The limit is more than the buyer has prepaid and free.", {
      available_units: available,
      needed_units: args.limit,
      shortfall_units: args.limit - available,
    });
  }
  const tab: TabRec = {
    id: args.id,
    label: args.label,
    state: "open",
    version: 1,
    limit: args.limit,
    spent: 0,
    last_call: false,
    rounds: [],
    approvals: [],
    opened_at: args.now,
  };
  doc.tab = tab;
  return tab;
}

export type OrderResult =
  | { outcome: "started"; round: RoundRec }
  | { outcome: "cut_off"; round: RoundRec }
  | { outcome: "already_done"; round: RoundRec }
  | { outcome: "already_running"; round: RoundRec };

/**
 * Asks to start a round. The whole maximum has to fit under the limit before
 * any work begins. If it does not fit, the round is cut off and nothing is spent.
 */
export function orderRound(
  doc: Doc,
  tabId: string,
  args: { key: string; label: string; max: number; now: string },
): OrderResult {
  const tab = requireTab(doc, tabId);
  if (tab.state !== "open" && tab.state !== "cut_off") {
    throw new LedgerError("tab_not_open", 409, `This tab is ${tab.state}.`, { state: tab.state });
  }
  if (!isWholePositive(args.max)) {
    throw new LedgerError("invalid_request", 400, "max_units must be a whole number above zero.");
  }
  let round = tab.rounds.find((r) => r.key === args.key);
  if (round?.state === "done") return { outcome: "already_done", round };
  if (round?.state === "running") return { outcome: "already_running", round };

  if (!round) {
    round = { key: args.key, label: args.label, state: "cut_off", max: args.max, done: 0, starts: 0, sample: [], simulated: false };
    tab.rounds.push(round);
  }
  // A cut-off tab stays cut off until the buyer answers, even for work that would fit.
  const fits = tab.state === "open" && round.max <= room(tab);
  if (!fits) {
    round.state = "cut_off";
    tab.state = "cut_off";
    return { outcome: "cut_off", round };
  }
  round.state = "running";
  round.starts += 1;
  round.started_at = args.now;
  round.hb = Date.parse(args.now) || undefined;
  return { outcome: "started", round };
}

/** Records finished units on a running round. Never goes past the round's maximum. */
export function pour(
  doc: Doc,
  tabId: string,
  key: string,
  units: number,
  extra: { sample?: RoundRec["sample"]; simulated?: boolean; lastCallRatio: number; nowMs?: number },
): { poured: number; round: RoundRec; hitLastCall: boolean } {
  const tab = requireTab(doc, tabId);
  const round = tab.rounds.find((r) => r.key === key);
  if (!round) throw new LedgerError("not_found", 404, "No such round on this tab.");
  if (round.state !== "running") {
    throw new LedgerError("round_not_running", 409, `This round is ${round.state}.`, { state: round.state });
  }
  if (!isWholePositive(units)) throw new LedgerError("invalid_request", 400, "units must be a whole number above zero.");
  const poured = Math.min(units, round.max - round.done);
  round.done += poured;
  tab.spent += poured;
  if (extra.sample?.length) round.sample = [...round.sample, ...extra.sample].slice(-SAMPLE_KEEP);
  if (extra.simulated) round.simulated = true;
  if (extra.nowMs) round.hb = extra.nowMs;
  const wasLastCall = tab.last_call;
  tab.last_call = tab.spent >= tab.limit * extra.lastCallRatio;
  return { poured, round, hitLastCall: tab.last_call && !wasLastCall };
}

/** Commits a running round. Any part of its maximum that was not used goes back to the tab's room. */
export function completeRound(doc: Doc, tabId: string, key: string, now: string): RoundRec {
  const tab = requireTab(doc, tabId);
  const round = tab.rounds.find((r) => r.key === key);
  if (!round) throw new LedgerError("not_found", 404, "No such round on this tab.");
  if (round.state === "done") return round;
  if (round.state !== "running") {
    throw new LedgerError("round_not_running", 409, `This round is ${round.state}.`, { state: round.state });
  }
  round.state = "done";
  round.max = round.done; // release the unused part of the reservation
  round.completed_at = now;
  // That can free enough room for the waiting rounds. If they now fit under the limit
  // the buyer already set, they go ahead without asking again.
  if (tab.state === "cut_off") {
    const waiting = tab.rounds.filter((r) => r.state === "cut_off");
    const needed = waiting.reduce((n, r) => n + r.max, 0);
    if (waiting.length > 0 && needed <= room(tab)) {
      for (const r of waiting) {
        r.state = "queued";
        r.hb = Date.parse(now) || undefined;
      }
      tab.state = "open";
    }
  }
  return round;
}

export function markMeterSent(doc: Doc, tabId: string, key: string, identifier: string, now: string): void {
  const tab = doc.tab?.id === tabId ? doc.tab : doc.history.find((t) => t.id === tabId);
  const round = tab?.rounds.find((r) => r.key === key);
  if (round) round.meter = { identifier, sent_at: now };
}

/**
 * The buyer raises the limit. Only money already prepaid and free can back it,
 * so an approval never needs a payment. Rounds that were cut off are queued to resume.
 */
export function approve(
  doc: Doc,
  tabId: string,
  args: { limit: number; version: number; now: string },
): { tab: TabRec; queued: string[] } {
  const tab = requireTab(doc, tabId);
  if (tab.state !== "cut_off") {
    throw new LedgerError("tab_not_cut_off", 409, "There is nothing waiting for approval on this tab.", { state: tab.state });
  }
  if (args.version !== tab.version) {
    throw new LedgerError("version_conflict", 409, "The limit changed since this screen was loaded.", {
      version: tab.version,
    });
  }
  if (!isWholePositive(args.limit) || args.limit <= tab.limit) {
    throw new LedgerError("invalid_request", 400, "The new limit must be higher than the current one.", {
      limit_units: tab.limit,
    });
  }
  const info = cutOffInfo(doc, 0);
  if (info && args.limit < info.min_limit) {
    throw new LedgerError("invalid_request", 400, "That limit is still too low for the waiting work.", {
      min_limit_units: info.min_limit,
    });
  }
  const delta = args.limit - tab.limit;
  const { available } = balance(doc);
  if (delta > available) {
    throw new LedgerError("funding_required", 402, "The buyer has not prepaid enough to cover that limit.", {
      available_units: available,
      needed_units: delta,
      shortfall_units: delta - available,
    });
  }
  tab.approvals.push({ at: args.now, from: tab.limit, to: args.limit });
  tab.limit = args.limit;
  tab.version += 1;
  tab.state = "open";
  const queued: string[] = [];
  for (const r of tab.rounds) {
    if (r.state === "cut_off") {
      r.state = "queued";
      r.hb = Date.parse(args.now) || undefined;
      queued.push(r.key);
    }
  }
  return { tab, queued };
}

/** A queued round goes back through the same door as a new one. */
export function queuedRounds(doc: Doc, tabId: string): RoundRec[] {
  const tab = doc.tab;
  if (!tab || tab.id !== tabId) return [];
  return tab.rounds.filter((r) => r.state === "queued");
}

/** The buyer closes out. Work must have stopped. The unused part of the limit stops being held at once. */
export function requestClose(doc: Doc, tabId: string, now: string): TabRec {
  const tab = requireTab(doc, tabId);
  if (tab.state === "closing") return tab;
  if (tab.state !== "open" && tab.state !== "cut_off") {
    throw new LedgerError("tab_not_open", 409, `This tab is ${tab.state}.`, { state: tab.state });
  }
  if (tab.rounds.some((r) => r.state === "running")) {
    throw new LedgerError("work_in_progress", 409, "A round is still running. Close out when it finishes.");
  }
  tab.state = "closing";
  tab.check = { status: "settling", used: tab.spent, released: tab.limit - tab.spent, started_at: now };
  return tab;
}

export function updateCheck(doc: Doc, tabId: string, patch: Partial<CheckRec>): void {
  const tab = doc.tab?.id === tabId ? doc.tab : doc.history.find((t) => t.id === tabId);
  if (tab?.check) Object.assign(tab.check, patch);
}

/** Settlement finished (or failed for good): the tab leaves the stage and its usage joins the closed total. */
export function finishClose(doc: Doc, tabId: string, patch: Partial<CheckRec>, now: string): TabRec | null {
  const tab = doc.tab;
  if (!tab || tab.id !== tabId || tab.state !== "closing") return null;
  if (tab.check) Object.assign(tab.check, patch);
  tab.state = "closed";
  tab.closed_at = now;
  doc.spent_closed += tab.spent;
  doc.tab = null;
  doc.history = [tab, ...doc.history].slice(0, HISTORY_KEEP);
  return tab;
}

/** Ends a tab that has done no work. The whole hold is released. */
export function voidTab(doc: Doc, tabId: string, now: string): TabRec {
  const tab = requireTab(doc, tabId);
  if (tab.spent > 0 || tab.rounds.some((r) => r.state === "running")) {
    throw new LedgerError("has_usage", 409, "This tab has work on it. Close it out instead.");
  }
  tab.state = "void";
  tab.closed_at = now;
  doc.tab = null;
  doc.history = [tab, ...doc.history].slice(0, HISTORY_KEEP);
  return tab;
}

// ---------------------------------------------------------------------------
// The comparison: what "check the balance, then spend" does with the same orders
// ---------------------------------------------------------------------------

export interface NaiveResult {
  limit: number;
  spent: number;
  over_limit: number;
  rounds: { key: string; label: string; started: boolean; units: number }[];
  timeline: { t_ms: number; event: string; round: string; room_seen?: number; spent?: number }[];
}

/**
 * Every worker reads the remaining room first and starts if it sees enough.
 * Nobody reserves anything, so workers that read at the same moment all start.
 * The overspend only shows up when the usage is reported afterwards.
 */
export function naiveRun(limit: number, rounds: { key: string; label: string; units: number }[]): NaiveResult {
  const timeline: NaiveResult["timeline"] = [];
  let spent = 0;
  // All workers check before any of them has reported usage.
  const seen = rounds.map((r) => {
    const roomSeen = limit - spent;
    timeline.push({ t_ms: 0, event: "round.checked", round: r.key, room_seen: roomSeen });
    return roomSeen;
  });
  const out = rounds.map((r, i) => {
    const started = seen[i] >= r.units;
    if (started) timeline.push({ t_ms: 5, event: "round.started", round: r.key });
    else timeline.push({ t_ms: 5, event: "round.refused", round: r.key });
    return { key: r.key, label: r.label, started, units: started ? r.units : 0 };
  });
  let t = 1000;
  for (const r of out) {
    if (!r.started) continue;
    spent += r.units;
    timeline.push({ t_ms: t, event: "usage.reported", round: r.key, spent });
    t += 400;
  }
  return { limit, spent, over_limit: Math.max(0, spent - limit), rounds: out, timeline };
}
