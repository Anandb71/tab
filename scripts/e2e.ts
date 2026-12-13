// End-to-end run of the whole flow against a Tab API (local by default) and the Stripe sandbox.
//   npx tsx scripts/e2e.ts [baseUrl] [profile]
// Uses the sandbox-only test top-up, so no browser is needed.

const base = (process.argv[2] ?? "http://localhost:8787").replace(/\/+$/, "");
const profile = process.argv[3] ?? "us";
const t0 = Date.now();
const log = (m: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s] ${m}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(base + path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

function check(cond: unknown, what: string): void {
  if (!cond) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  log(`ok   ${what}`);
}

const bal = (s: any) =>
  `funded ${s.balance.funded.formatted} | spent ${s.balance.spent.formatted} | held ${s.balance.held.formatted} | available ${s.balance.available.formatted} | payments ${s.balance.payments}`;

async function until(accountId: string, done: (s: any) => boolean, what: string, maxMs = 240_000): Promise<any> {
  const start = Date.now();
  for (;;) {
    const { json } = await call("GET", `/api/accounts/${accountId}`);
    if (done(json)) return json;
    if (Date.now() - start > maxMs) {
      console.error(`FAIL: timed out waiting for ${what}`);
      console.error(JSON.stringify(json.tab ?? json, null, 1).slice(0, 1500));
      process.exit(1);
    }
    await sleep(Math.min(json.poll_ms ?? 500, 1000));
  }
}

const health = await call("GET", "/api/health");
check(health.status === 200 && health.json.ok, `health (${base}): store=${health.json.store} worker=${health.json.worker?.mode} webhook=${health.json.webhook_configured}`);

let r = await call("POST", "/api/accounts", { profile });
check(r.status === 201, `account created: ${r.json.account?.id} ${r.json.account?.profile?.buyer_name} (${r.json.account?.profile?.currency})`);
const account = r.json.account.id as string;

r = await call("POST", `/api/accounts/${account}/tabs`, { limit_units: 600 });
check(r.status === 402 && r.json.error?.code === "insufficient_funds", `opening a tab with no money is refused: 402 ${r.json.error?.code}, shortfall ${r.json.error?.shortfall?.formatted}`);

r = await call("POST", `/api/accounts/${account}/test-topup`, { packs: 1 });
check(r.status === 200 && r.json.balance?.funded?.units === 1000, `pack paid and granted: ${bal(r.json)}`);

r = await call("POST", `/api/accounts/${account}/naive-run`, { limit_units: 600, rounds: ["es", "fr"] });
check(r.json.over_limit?.units === 200, `without Tab: both rounds start, spent ${r.json.spent?.formatted} on a ${r.json.limit?.formatted} limit, over by ${r.json.over_limit?.formatted}`);

r = await call("POST", `/api/accounts/${account}/tabs`, { limit_units: 600 });
check(r.status === 201 && r.json.tab?.state === "open", `tab opened: ${r.json.tab?.id} limit ${r.json.tab?.limit?.formatted} | ${bal(r.json)}`);
const tab = r.json.tab.id as string;

r = await call("POST", `/api/tabs/${tab}/run`, { rounds: ["es", "fr"], pace: "fast" });
const states = (r.json.tab?.rounds ?? []).map((x: any) => `${x.key}:${x.state}`).join(" ");
check(r.status === 202 && r.json.tab?.state === "cut_off", `two rounds ordered at once -> ${states} | tab ${r.json.tab?.state}`);
const cut = r.json.tab.cut_off;
check(cut && cut.needed.units === 400 && cut.room.units === 200 && cut.payment_needed.units === 0, `cut off: needs ${cut?.needed?.formatted}, room ${cut?.room?.formatted}, min limit ${cut?.min_limit?.formatted}, payment needed ${cut?.payment_needed?.formatted}`);
const cutRound = r.json.tab.rounds.find((x: any) => x.state === "cut_off");
check(cutRound.starts === 0 && cutRound.done.units === 0, `the refused round never started (starts=${cutRound.starts}, done=${cutRound.done.units})`);

let s = await until(account, (x) => x.tab?.rounds?.some((y: any) => y.state === "done"), "first round to finish");
const first = s.tab.rounds.find((y: any) => y.state === "done");
check(s.tab.spent.units === 400, `first round done: ${first.label} ${first.done.units} listings, spent ${s.tab.spent.formatted}, simulated=${first.simulated}, sample "${first.sample.at(-1)?.source}" -> "${first.sample.at(-1)?.output}"`);

r = await call("POST", `/api/tabs/${tab}/approve`, { option: "exact", version: s.tab.version + 7 });
check(r.status === 409 && r.json.error?.code === "version_conflict", `stale approval refused: 409 ${r.json.error?.code}`);

r = await call("POST", `/api/tabs/${tab}/approve`, { option: "exact", version: s.tab.version });
check(r.status === 200 && r.json.tab?.limit?.units === 800 && r.json.balance?.payments === 1, `approved: limit ${r.json.tab?.limit?.formatted}, payments still ${r.json.balance?.payments}`);

s = await until(account, (x) => x.tab?.rounds?.every((y: any) => y.state === "done"), "second round to finish");
const second = s.tab.rounds.find((y: any) => y.key === cutRound.key);
check(s.tab.spent.units === 800 && second.starts === 1, `resumed round done: spent ${s.tab.spent.formatted}, that round started ${second.starts} time(s) | ${bal(s)}`);

r = await call("POST", `/api/tabs/${tab}/run`, { rounds: ["es", "fr"], pace: "fast" });
check(r.json.tab?.spent?.units === 800, `retrying the same rounds charges nothing (spent still ${r.json.tab?.spent?.formatted})`);

s = await until(account, (x) => x.tab?.rounds?.every((y: any) => y.stripe_meter_event), "meter events");
check(true, `meter events on Stripe: ${s.tab.rounds.map((y: any) => y.stripe_meter_event.identifier).join(", ")}`);

r = await call("POST", `/api/tabs/${tab}/close`);
check(r.status === 202 && r.json.tab?.state === "closing", `close out: ${r.json.tab?.check?.used?.formatted} used, ${r.json.tab?.check?.released?.formatted} released | ${bal(r.json)}`);

const tClose = Date.now();
s = await until(account, (x) => x.tab === null && x.history?.[0]?.id === tab, "the check to settle");
const chk = s.history[0].check;
log(`settled in ${((Date.now() - tClose) / 1000).toFixed(1)}s: invoice ${chk.stripe_invoice?.id} ${chk.stripe_invoice?.status}, stripe saw ${chk.stripe_units_seen} units, credits applied ${chk.credits_applied?.formatted}, due ${chk.amount_due?.formatted}${chk.error ? `, note: ${chk.error}` : ""}`);
check(chk.status === "settled" && chk.stripe_invoice?.id, "check settled with a Stripe invoice");
check(chk.amount_due?.minor === 0, `amount due is ${chk.amount_due?.formatted}: credits covered the usage`);
check(s.balance.available.units === 200 && s.balance.held.units === 0, `final: ${bal(s)}`);

const tr = await call("GET", `/api/accounts/${account}/stripe`);
check(tr.status === 200, `stripe read: credit balance ${tr.json.credit_balance?.formatted}, ${tr.json.credit_grants?.length} grant(s), ${tr.json.subscriptions?.length} subscription(s), ${tr.json.invoices?.length} invoice(s)`);

if (process.argv[4] === "again") {
  // A second tab opened straight after the first: its bill must hold only its own usage.
  r = await call("POST", `/api/accounts/${account}/test-topup`, { packs: 1 });
  check(r.status === 200 && r.json.balance?.available?.units === 1200, `second pack: ${bal(r.json)}`);
  r = await call("POST", `/api/accounts/${account}/tabs`, { limit_units: 400 });
  check(r.status === 201, `second tab opened at once: ${r.json.tab?.id}, Stripe subscription ${r.json.tab?.stripe?.subscription ?? "follows after the usage minute"}`);
  const tab2 = r.json.tab.id as string;
  r = await call("POST", `/api/tabs/${tab2}/run`, { rounds: ["de"], pace: "fast" });
  check(r.status === 202 && r.json.tab?.rounds?.[0]?.state === "running", "second tab: German round running");
  s = await until(account, (x) => x.tab?.rounds?.every((y: any) => y.state === "done" && y.stripe_meter_event), "second tab's round and meter event", 180_000);
  check(s.tab.spent.units === 400 && !!s.tab.stripe.subscription, `second tab: 400 listings done, subscription ${s.tab.stripe.subscription}`);
  r = await call("POST", `/api/tabs/${tab2}/close`);
  s = await until(account, (x) => x.tab === null && x.history?.[0]?.id === tab2, "the second check to settle");
  const chk2 = s.history[0].check;
  check(chk2.stripe_units_seen === 400 && chk2.credits_applied?.units === 400 && chk2.amount_due?.minor === 0, `second check: Stripe billed ${chk2.stripe_units_seen} listings, credits applied ${chk2.credits_applied?.formatted}, due ${chk2.amount_due?.formatted}`);
  const tr2 = await call("GET", `/api/accounts/${account}/stripe`);
  check(tr2.json.credit_balance?.units === s.balance.available.units, `Stripe credit balance ${tr2.json.credit_balance?.formatted} equals ledger available ${s.balance.available.formatted}`);
}

console.log("\nFeed (oldest first):");
for (const ev of [...s.feed].reverse()) console.log(`  ${ev.at.slice(11, 19)} ${ev.source.padEnd(7)} ${ev.type.padEnd(20)} ${ev.message}`);
console.log(`\nALL CHECKS PASSED in ${((Date.now() - t0) / 1000).toFixed(1)}s. Customer: ${s.stripe.customer_url}`);
