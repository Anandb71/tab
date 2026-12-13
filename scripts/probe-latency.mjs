// Tab sandbox probe: how long until a meter event is visible in (a) meter event summaries and (b) invoices.createPreview?
// Sends one event (value 1) every --gap ms, polls every second, prints every "flip" and per-event latency stats.
// Run: node scripts/probe-latency.mjs [--events 30] [--gap 5000] [--meter mtr_... --price price_...]
//   --meter/--price reuse an existing "Tab smoke" meter + metered price (warm meter); default creates fresh ones.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Stripe from 'stripe';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const KEY = process.env.STRIPE_SECRET_KEY;
if (!KEY || !/^(sk|rk)_test_/.test(KEY)) { console.error('STRIPE_SECRET_KEY missing or not a test-mode key'); process.exit(1); }
const stripe = new Stripe(KEY, { maxNetworkRetries: 1, timeout: 30000 });

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const N = Number(arg('events', 30));
const GAP = Number(arg('gap', 5000));
const TS = Math.floor(Date.now() / 1000);
const META = { app: 'tab', kind: 'smoke', run: String(TS), probe: 'latency' };
const T0 = performance.now();
const now = () => performance.now();
const sec = (t) => ((t - T0) / 1000).toFixed(1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scrub = (s) => String(s).split(KEY).join('[REDACTED_KEY]');
const out = (s) => console.log(scrub(`+${sec(now()).padStart(5)}s ${s}`));
const clock = () => new Date().toISOString().slice(14, 21); // mm:ss.s (UTC) to spot minute alignment

async function main() {
  let meter; let price;
  if (arg('meter') && arg('price')) {
    meter = await stripe.billing.meters.retrieve(arg('meter'));
    if (!String(meter.display_name).startsWith('Tab smoke')) throw new Error('refusing to reuse a meter that is not a "Tab smoke" object');
    price = await stripe.prices.retrieve(arg('price'));
    if (price.metadata?.kind !== 'smoke' || price.recurring?.meter !== meter.id) throw new Error('refusing to reuse a price that is not a smoke price on this meter');
    out(`reusing WARM meter ${meter.id} (age ${TS - meter.created}s) price ${price.id}`);
  } else {
    meter = await stripe.billing.meters.create({
      display_name: `Tab smoke latency probe ${TS}`, event_name: `tab_smoke_probe_${TS}`,
      default_aggregation: { formula: 'sum' },
      customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
      value_settings: { event_payload_key: 'value' },
    });
    const product = await stripe.products.create({ name: `Tab smoke latency probe ${TS}`, metadata: META });
    price = await stripe.prices.create({
      product: product.id, nickname: `Tab smoke latency probe ${TS}`, currency: 'usd', unit_amount_decimal: '0.5',
      recurring: { interval: 'month', usage_type: 'metered', meter: meter.id }, metadata: META,
    });
    out(`created COLD meter ${meter.id} price ${price.id}`);
  }
  const cus = await stripe.customers.create({
    name: 'Tab smoke Latency Probe', email: `tab-smoke-probe-${TS}@example.com`,
    address: { line1: '510 Townsend St', city: 'San Francisco', state: 'CA', postal_code: '94103', country: 'US' },
    description: `Tab smoke latency probe ${TS}`, metadata: META,
  });
  const sub = await stripe.subscriptions.create({ customer: cus.id, items: [{ price: price.id }], description: `Tab smoke latency probe ${TS}`, metadata: META });
  out(`customer ${cus.id} subscription ${sub.id} status=${sub.status}; sending ${N} events, one every ${GAP}ms`);

  const start = Math.floor(TS / 60) * 60 - 60;
  const summaryTotal = async () => {
    const end = Math.floor(Date.now() / 1000 / 60) * 60 + 120;
    const r = await stripe.billing.meters.listEventSummaries(meter.id, { customer: cus.id, start_time: start, end_time: end, limit: 100 });
    return r.data.reduce((a, d) => a + d.aggregated_value, 0);
  };
  const previewQty = async () => {
    const p = await stripe.invoices.createPreview({ customer: cus.id, subscription: sub.id });
    return p.lines?.data?.[0]?.quantity ?? 0;
  };

  const sent = []; // index n-1 -> time the create call returned
  const sendMs = [];
  let sendDone = false;
  const sender = (async () => {
    for (let n = 1; n <= N; n++) {
      const t = now();
      try {
        await stripe.billing.meterEvents.create({ event_name: meter.event_name, payload: { stripe_customer_id: cus.id, value: '1' }, identifier: `tab_smoke_probe_${TS}_${n}` });
        sent[n - 1] = now(); sendMs.push(Math.round(now() - t));
      } catch (e) { out(`send #${n} ERROR ${e.message}`); sent[n - 1] = now(); }
      if (n < N) await sleep(Math.max(0, GAP - (now() - t)));
    }
    sendDone = true;
    out(`all ${N} events sent (create call ms: min=${Math.min(...sendMs)} max=${Math.max(...sendMs)})`);
  })();

  const lat = { summary: [], preview: [] };
  const seen = { summary: 0, preview: 0 };
  const flips = { summary: [], preview: [] };
  let lastSendDoneAt = null;
  for (;;) {
    const it = now();
    const [s, p] = await Promise.all([summaryTotal().catch(() => null), previewQty().catch(() => null)]);
    const t = now();
    for (const [kind, v] of [['summary', s], ['preview', p]]) {
      if (v != null && v > seen[kind]) {
        const from = seen[kind];
        const ls = [];
        for (let n = from + 1; n <= v; n++) if (sent[n - 1] != null) ls.push((t - sent[n - 1]) / 1000);
        lat[kind].push(...ls);
        flips[kind].push(t);
        out(`${kind.padEnd(7)} flip at clock ${clock()}: ${from} -> ${v} (+${v - from} events) latency newest=${ls.length ? Math.min(...ls).toFixed(1) : '?'}s oldest=${ls.length ? Math.max(...ls).toFixed(1) : '?'}s`);
        seen[kind] = v;
      }
    }
    if (sendDone && lastSendDoneAt == null) lastSendDoneAt = now();
    if (sendDone && seen.summary >= N && seen.preview >= N) break;
    if (lastSendDoneAt != null && (now() - lastSendDoneAt) / 1000 > 180) { out('giving up 180s after last send'); break; }
    await sleep(Math.max(0, 1000 - (now() - it)));
  }
  await sender;

  const stats = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const q = (f) => s[Math.min(s.length - 1, Math.floor(f * s.length))]; return { n: s.length, min: +s[0].toFixed(1), p50: +q(0.5).toFixed(1), p90: +q(0.9).toFixed(1), max: +s[s.length - 1].toFixed(1) }; };
  const gaps = (a) => a.slice(1).map((t, i) => +((t - a[i]) / 1000).toFixed(1));
  out(`RESULT summary latency seconds ${JSON.stringify(stats(lat.summary))} flip gaps ${JSON.stringify(gaps(flips.summary))}`);
  out(`RESULT preview latency seconds ${JSON.stringify(stats(lat.preview))} flip gaps ${JSON.stringify(gaps(flips.preview))}`);
  out(`RESULT visible totals: summary=${seen.summary}/${N} preview=${seen.preview}/${N}`);

  const c = await stripe.subscriptions.cancel(sub.id); // tidy own object, no invoice
  out(`tidy: cancelled own probe subscription ${c.id} status=${c.status}`);
}

main().catch((e) => { out(`FATAL ${e?.message ?? e}`); process.exitCode = 1; });
