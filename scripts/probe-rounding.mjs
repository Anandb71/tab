// Tab sandbox probe: how does Stripe round quantity x unit_amount_decimal on a metered invoice line?
// Uses half-cent cases (e.g. 5 x 0.5c = 2.5c) that tell round-half-up from round-half-even, floor and ceil.
// Run: node scripts/probe-rounding.mjs [--meter mtr_... --price price_...]
//   --meter/--price reuse a "Tab smoke" meter and its metered price (must have gbp + sgd currency_options);
//   default creates fresh ones. Only previews are read; the probe subscriptions are cancelled without invoicing.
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
const TS = Math.floor(Date.now() / 1000);
const META = { app: 'tab', kind: 'smoke', run: String(TS), probe: 'rounding' };
const T0 = performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (s) => console.log(String(`+${((performance.now() - T0) / 1000).toFixed(1).padStart(5)}s ${s}`).split(KEY).join('[REDACTED_KEY]'));

const UNIT_X100 = { usd: 50, gbp: 40, sgd: 65 }; // unit_amount_decimal x 100 (0.5c, 0.4p, 0.65c)
const ADDR = {
  usd: { line1: '510 Townsend St', city: 'San Francisco', state: 'CA', postal_code: '94103', country: 'US' },
  gbp: { line1: '1 Kingsway', city: 'London', postal_code: 'WC2B 6XD', country: 'GB' },
  sgd: { line1: '1 Raffles Place', city: 'Singapore', postal_code: '048616', country: 'SG' },
};
const CASES = [
  { currency: 'usd', qty: 1 },   // 0.5c
  { currency: 'usd', qty: 5 },   // 2.5c
  { currency: 'usd', qty: 125 }, // 62.5c
  { currency: 'usd', qty: 3 },   // 1.5c
  { currency: 'usd', qty: 3, events: [1, 1, 1] }, // three events of 1 unit: 2c if rounded once per line, 3c if rounded per event
  { currency: 'sgd', qty: 10 },  // 6.5c
  { currency: 'sgd', qty: 1 },   // 0.65c
  { currency: 'gbp', qty: 1 },   // 0.4p
  { currency: 'gbp', qty: 2 },   // 0.8p
];
const rules = (x100) => {
  const q = Math.floor(x100 / 100); const r = x100 % 100;
  return {
    half_up: r >= 50 ? q + 1 : q,
    half_even: r > 50 ? q + 1 : r < 50 ? q : (q % 2 === 0 ? q : q + 1),
    floor: q,
    ceil: r > 0 ? q + 1 : q,
  };
};

async function main() {
  let meter; let price;
  if (arg('meter') && arg('price')) {
    meter = await stripe.billing.meters.retrieve(arg('meter'));
    if (!String(meter.display_name).startsWith('Tab smoke')) throw new Error('refusing to reuse a meter that is not a "Tab smoke" object');
    price = await stripe.prices.retrieve(arg('price'));
    if (price.metadata?.kind !== 'smoke' || price.recurring?.meter !== meter.id) throw new Error('refusing to reuse a price that is not a smoke price on this meter');
    out(`reusing meter ${meter.id} price ${price.id}`);
  } else {
    meter = await stripe.billing.meters.create({
      display_name: `Tab smoke rounding probe ${TS}`, event_name: `tab_smoke_rounding_${TS}`,
      default_aggregation: { formula: 'sum' },
      customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
      value_settings: { event_payload_key: 'value' },
    });
    const product = await stripe.products.create({ name: `Tab smoke rounding probe ${TS}`, metadata: META });
    price = await stripe.prices.create({
      product: product.id, nickname: `Tab smoke rounding probe ${TS}`, currency: 'usd', unit_amount_decimal: '0.5',
      recurring: { interval: 'month', usage_type: 'metered', meter: meter.id },
      currency_options: { gbp: { unit_amount_decimal: '0.4' }, sgd: { unit_amount_decimal: '0.65' } }, metadata: META,
    });
    out(`created meter ${meter.id} price ${price.id}`);
  }

  const rows = await Promise.all(CASES.map(async (c, i) => {
    const cus = await stripe.customers.create({
      name: `Tab smoke Rounding ${c.currency.toUpperCase()} ${c.qty}`, email: `tab-smoke-rounding-${i}-${TS}@example.com`,
      address: ADDR[c.currency], description: `Tab smoke rounding probe ${TS}`, metadata: META,
    });
    const params = { customer: cus.id, items: [{ price: price.id }], description: `Tab smoke rounding probe ${TS}`, metadata: META };
    if (c.currency !== price.currency) params.currency = c.currency;
    const sub = await stripe.subscriptions.create(params);
    const events = c.events ?? [c.qty];
    for (let k = 0; k < events.length; k++) {
      await stripe.billing.meterEvents.create({ event_name: meter.event_name, payload: { stripe_customer_id: cus.id, value: String(events[k]) }, identifier: `tab_smoke_rounding_${TS}_${i}_${k}` });
    }
    return { ...c, events, cus, sub, sent: performance.now(), line: null };
  }));
  out(`${rows.length} customers + subscriptions created, meter events sent; polling previews every 3s`);

  const deadline = performance.now() + 150000;
  while (performance.now() < deadline && rows.some((r) => !r.line)) {
    await sleep(3000);
    await Promise.all(rows.filter((r) => !r.line).map(async (r) => {
      try {
        const pv = await stripe.invoices.createPreview({ customer: r.cus.id, subscription: r.sub.id });
        const l = pv.lines?.data?.[0];
        if (l && l.quantity === r.qty) { r.line = l; r.sec = ((performance.now() - r.sent) / 1000).toFixed(1); r.total = pv.total; r.subtotal = pv.subtotal; }
      } catch (e) { out(`preview error ${e.message}`); }
    }));
  }

  const tally = { half_up: 0, half_even: 0, floor: 0, ceil: 0 };
  for (const r of rows) {
    const x100 = r.qty * UNIT_X100[r.currency];
    const pred = rules(x100);
    if (!r.line) { out(`FAIL ${r.currency} qty=${r.qty}: usage not visible within 150s`); continue; }
    const match = Object.keys(pred).filter((k) => pred[k] === r.line.amount);
    for (const k of match) tally[k]++;
    out(`PASS ${r.currency} qty=${r.qty} events=${JSON.stringify(r.events)} exact=${(x100 / 100).toFixed(2)} minor units -> line.amount=${r.line.amount} invoice.subtotal=${r.subtotal} (visible after ${r.sec}s) matches: ${match.join(', ') || 'NONE'} | description="${r.line.description}"`);
  }
  const seen = rows.filter((r) => r.line).length;
  out(`RESULT rules consistent with all ${seen} observed lines: ${Object.keys(tally).filter((k) => tally[k] === seen).join(', ') || 'none'} (tally ${JSON.stringify(tally)})`);

  for (const r of rows) { try { await stripe.subscriptions.cancel(r.sub.id); } catch (e) { out(`tidy error ${e.message}`); } }
  out('tidy: cancelled own probe subscriptions (no invoices)');
}

main().catch((e) => { out(`FATAL ${e?.message ?? e}`); process.exitCode = 1; });
