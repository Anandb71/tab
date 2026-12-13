import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addFunding, approve, balance, completeRound, cutOffInfo, finishClose, LedgerError,
  naiveRun, newDoc, openTab, orderRound, pour, requestClose, reserved, room, voidTab,
  type Doc, type FundingRec,
} from "../src/ledger.js";

const now = "2026-12-13T06:00:00Z";
const later = "2026-12-13T06:01:00Z";
const options = { lastCallRatio: 0.8 };

function pack(session: string, units: number): FundingRec {
  return { session, grant: `grant-${session}`, units, at: now, via: "test" };
}

function funded(units = 1000) {
  const doc = newDoc("buyer", "us", now);
  addFunding(doc, pack("initial", units));
  return doc;
}

function open(doc: Doc, limit = 600, id = "tab") {
  return openTab(doc, { id, label: "Localize", limit, now });
}

function order(doc: Doc, key: string, max = 400) {
  return orderRound(doc, "tab", { key, label: key, max, now });
}

function twoOrders() {
  const doc = funded();
  const tab = open(doc);
  const first = order(doc, "es");
  const second = order(doc, "fr");
  return { doc, tab, first, second };
}

function expectError(doc: Doc, action: () => unknown, status: number, code: string) {
  const before = JSON.stringify(doc);
  let details: LedgerError["details"] = {};
  assert.throws(action, (error: unknown) => {
    assert.ok(error instanceof LedgerError);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    details = error.details;
    return true;
  });
  assert.equal(JSON.stringify(doc), before, `${code} changed the document`);
  return details;
}

test("funding credits each Checkout session once across return and webhook", () => {
  const doc = newDoc("buyer", "us", now);
  assert.equal(addFunding(doc, { ...pack("a", 500), via: "return" }).added, true);
  const before = JSON.stringify(doc);
  assert.equal(addFunding(doc, { ...pack("a", 500), via: "webhook", at: later }).added, false);
  assert.equal(JSON.stringify(doc), before);
  assert.equal(addFunding(doc, pack("b", 500)).added, true);
  assert.equal(balance(doc).funded, 1000);
  assert.equal(balance(doc).payments, 2);
});

test("openTab reports the shortfall, holds the whole limit and refuses a second tab", () => {
  const doc = funded();
  const details = expectError(doc, () => open(doc, 1150), 402, "insufficient_funds");
  assert.equal(details.shortfall_units, 150);
  open(doc);
  assert.equal(balance(doc).held, 600);
  assert.equal(balance(doc).available, 400);
  expectError(doc, () => open(doc, 100, "other"), 409, "tab_already_open");
});

test("two 400-unit orders against 600 cut off the second before any work starts", () => {
  const { doc, tab, first, second } = twoOrders();
  assert.equal(first.outcome, "started");
  assert.equal(first.round.state, "running");
  assert.equal(second.outcome, "cut_off");
  assert.equal(second.round.state, "cut_off");
  assert.equal(second.round.starts, 0);
  assert.equal(second.round.done, 0);
  assert.equal(tab.spent, 0);
  assert.equal(tab.state, "cut_off");
  const info = cutOffInfo(doc, 0);
  assert.ok(info);
  assert.equal(info.needed, 400);
  assert.equal(info.room, 200);
  assert.equal(info.min_limit, 800);
  assert.equal(info.payment_needed, 0);
});

test("partial pours replace reservations with spend without changing room", () => {
  const { doc, tab } = twoOrders();
  assert.equal(room(tab), 200);
  pour(doc, tab.id, "es", 125, options);
  assert.equal(tab.spent, 125);
  assert.equal(reserved(tab), 275);
  assert.equal(room(tab), 200);
  assert.equal(balance(doc).available, 400);
});

test("approval checks version, minimum and free funds before queuing a single restart", () => {
  const { doc, tab, second } = twoOrders();
  const version = tab.version;
  const raise = (limit: number, v = version) => approve(doc, tab.id, { limit, version: v, now });
  expectError(doc, () => raise(800, version - 1), 409, "version_conflict");
  assert.equal(expectError(doc, () => raise(799), 400, "invalid_request").min_limit_units, 800);
  assert.equal(expectError(doc, () => raise(1001), 402, "funding_required").shortfall_units, 1);
  assert.deepEqual(raise(800).queued, ["fr"]);
  assert.equal(tab.version, version + 1);
  assert.equal(tab.state, "open");
  assert.equal(tab.limit, 800);
  assert.equal(balance(doc).available, 200);
  assert.equal(second.round.state, "queued");
  assert.equal(second.round.starts, 0);
  const resumed = order(doc, "fr");
  assert.equal(resumed.outcome, "started");
  assert.equal(resumed.round.starts, 1);
  assert.equal(room(tab), 0);
});

test("retries cannot restart work, overpour or change a completed round", () => {
  const doc = funded();
  const tab = open(doc);
  order(doc, "es");
  const running = JSON.stringify(doc);
  assert.equal(order(doc, "es").outcome, "already_running");
  assert.equal(JSON.stringify(doc), running);
  assert.equal(pour(doc, tab.id, "es", 350, options).poured, 350);
  assert.equal(pour(doc, tab.id, "es", 100, options).poured, 50);
  assert.equal(pour(doc, tab.id, "es", 1, options).poured, 0);
  assert.equal(tab.spent, 400);
  const round = completeRound(doc, tab.id, "es", now);
  assert.equal(round.done, 400);
  assert.equal(round.state, "done");
  const done = JSON.stringify(doc);
  completeRound(doc, tab.id, "es", later);
  assert.equal(JSON.stringify(doc), done);
  assert.equal(order(doc, "es").outcome, "already_done");
  assert.equal(JSON.stringify(doc), done);
});

test("early completion returns only the unused reservation to the tab", () => {
  const doc = funded();
  const tab = open(doc);
  order(doc, "es");
  pour(doc, tab.id, "es", 150, options);
  assert.equal(room(tab), 200);
  const round = completeRound(doc, tab.id, "es", now);
  assert.equal(round.max, 150);
  assert.equal(round.max, round.done);
  assert.equal(reserved(tab), 0);
  assert.equal(room(tab), 450);
  assert.equal(balance(doc).available, 400);
});

test("after early completion the waiting round can resume at the advertised minimum", () => {
  const { doc, tab } = twoOrders();
  pour(doc, tab.id, "es", 200, options);
  completeRound(doc, tab.id, "es", now);
  assert.equal(room(tab), 400);
  const info = cutOffInfo(doc, 0);
  if (info) {
    assert.equal(info.payment_needed, 0);
    approve(doc, tab.id, { limit: info.min_limit, version: tab.version, now });
  }
  assert.equal(order(doc, "fr").outcome, "started");
});

test("close waits for work, releases immediately and adds usage to previous closed spend", () => {
  const doc = funded();
  let total = 0;
  for (const used of [150, 250]) {
    const tab = open(doc, 600, `tab-${used}`);
    orderRound(doc, tab.id, { key: "es", label: "es", max: 400, now });
    pour(doc, tab.id, "es", used, options);
    expectError(doc, () => requestClose(doc, tab.id, now), 409, "work_in_progress");
    completeRound(doc, tab.id, "es", now);
    assert.equal(balance(doc).held, 600 - used);
    requestClose(doc, tab.id, now);
    assert.equal(tab.state, "closing");
    assert.equal(tab.check?.used, used);
    assert.equal(tab.check?.released, 600 - used);
    assert.equal(balance(doc).held, 0);
    assert.equal(doc.spent_closed, total);
    total += used;
    assert.equal(balance(doc).available, 1000 - total);
    finishClose(doc, tab.id, { status: "settled" }, later);
    assert.equal(doc.tab, null);
    assert.equal(doc.history[0].id, tab.id);
    assert.equal(doc.history[0].state, "closed");
    assert.equal(doc.spent_closed, total);
    assert.equal(balance(doc).spent, total);
    assert.equal(balance(doc).available, 1000 - total);
  }
});

test("void releases the entire hold and refuses running or spent work", () => {
  const doc = funded();
  open(doc, 600, "empty");
  assert.equal(voidTab(doc, "empty", now).state, "void");
  assert.equal(doc.tab, null);
  assert.equal(balance(doc).held, 0);
  assert.equal(balance(doc).available, 1000);
  open(doc);
  order(doc, "es");
  expectError(doc, () => voidTab(doc, "tab", now), 409, "has_usage");
  pour(doc, "tab", "es", 1, options);
  completeRound(doc, "tab", "es", now);
  expectError(doc, () => voidTab(doc, "tab", now), 409, "has_usage");
});

test("naive balance checks let both workers start and overspend by 200", () => {
  const result = naiveRun(600, ["es", "fr"].map(key => ({ key, label: key, units: 400 })));
  assert.deepEqual(result.rounds.map(r => r.started), [true, true]);
  assert.equal(result.spent, 800);
  assert.equal(result.over_limit, 200);
});

function assertInvariants(doc: Doc, context: string) {
  const b = balance(doc);
  const tab = doc.tab;
  const active = tab && (tab.state === "open" || tab.state === "cut_off");
  assert.equal(b.funded, doc.funding.reduce((sum, f) => sum + f.units, 0), context);
  assert.equal(b.spent, doc.spent_closed + (tab?.spent ?? 0), context);
  assert.equal(b.held, active ? tab.limit - tab.spent : 0, context);
  assert.equal(b.available, b.funded - b.spent - b.held, context);
  assert.ok(b.available >= 0, `${context} available = ${b.available}`);
  if (active) {
    const unfinished = tab.rounds.reduce((sum, r) =>
      sum + (r.state === "running" ? r.max - r.done : 0), 0);
    assert.equal(reserved(tab), unfinished, context);
    assert.ok(tab.spent + reserved(tab) <= tab.limit, `${context} over limit`);
    assert.equal(room(tab), tab.limit - tab.spent - unfinished, context);
    assert.ok(room(tab) >= 0, `${context} negative room`);
  }
  for (const t of tab ? [tab, ...doc.history] : doc.history) {
    assert.equal(t.spent, t.rounds.reduce((sum, r) => sum + r.done, 0), context);
    for (const r of t.rounds) {
      assert.ok(r.done <= r.max, `${context} ${t.id}/${r.key} exceeded max`);
    }
  }
}

function step(doc: Doc, context: string, action: () => unknown) {
  const before = JSON.stringify(doc);
  try {
    action();
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    assert.equal(JSON.stringify(doc), before, `${context} mutated on ${error.code}`);
  }
  assertInvariants(doc, context);
}

test("negative funding cannot make the available balance negative", () => {
  const doc = newDoc("buyer", "us", now);
  step(doc, "fund -1", () => addFunding(doc, pack("negative", -1)));
});

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("ledger invariants survive 300 seeded runs of 60 operations", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const random = mulberry32(seed);
    const int = (n: number) => Math.floor(random() * n);
    const doc = funded();
    assertInvariants(doc, `seed ${seed} initial funding`);
    for (let i = 0; i < 60; i++) {
      const tab = doc.tab;
      const id = tab?.id ?? "missing";
      const running = tab?.rounds.filter(r => r.state === "running") ?? [];
      const key = running.length && int(4) ? running[int(running.length)].key : `r${int(6)}`;
      const min = cutOffInfo(doc, 0)?.min_limit ?? (tab?.limit ?? 0) + 1;
      const operations = {
        fund: () => addFunding(doc, pack(`session-${int(12)}`, 500)),
        open: () => open(doc, 100 + int(10) * 100, `tab-${i}`),
        order: () => orderRound(doc, id, {
          key: `r${int(6)}`, label: "round", max: 1 + int(500), now,
        }),
        pour: () => pour(doc, id, key, 1 + int(300), options),
        complete: () => completeRound(doc, id, key, now),
        approve: () => approve(doc, id, {
          version: int(5) ? tab?.version ?? 0 : 0, limit: int(3) ? min : min - 1, now,
        }),
        close: () => requestClose(doc, id, now),
        void: () => voidTab(doc, id, now),
      };
      // Favor useful transitions while still trying invalid operations and retries.
      const choices: (keyof typeof operations)[] = [
        "fund", "open", "order", "pour", "complete", "approve", "close", "void",
      ];
      if (!tab) choices.push("open", "open", "open");
      else if (tab.state === "cut_off") choices.push("approve", "fund");
      else choices.push("order", "order");
      if (running.length) choices.push("pour", "pour", "complete", "complete");
      const op = choices[int(choices.length)];
      const context = `seed ${seed} step ${i} ${op}`;
      step(doc, context, operations[op]);
      if (op === "close" && doc.tab?.state === "closing") {
        step(doc, `${context} finish`, () => finishClose(doc, id, { status: "settled" }, later));
      }
    }
  }
});
