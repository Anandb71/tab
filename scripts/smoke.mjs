// Tab sandbox smoke test. Run: node scripts/smoke.mjs [--keep] [--skip-extras] [--skip-variants]
// Creates fresh "Tab smoke ..." objects (timestamp suffix) in the Stripe SANDBOX and prints PASS/FAIL facts.
// Never prints the secret key. Refuses to run with a non-test key.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Stripe from 'stripe';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });

const KEY = process.env.STRIPE_SECRET_KEY;
if (!KEY) { console.error('STRIPE_SECRET_KEY missing in .env'); process.exit(1); }
if (!/^(sk|rk)_test_/.test(KEY)) { console.error('Refusing to run: STRIPE_SECRET_KEY is not a test-mode key'); process.exit(1); }

const ARGS = new Set(process.argv.slice(2));
const KEEP = ARGS.has('--keep');
const SKIP_EXTRAS = ARGS.has('--skip-extras');
const SKIP_VARIANTS = ARGS.has('--skip-variants');

const stripe = new Stripe(KEY, { maxNetworkRetries: 1, timeout: 30000 });

// ---------- helpers ----------
const TS = Math.floor(Date.now() / 1000);
const META = { app: 'tab', kind: 'smoke', run: String(TS) };
const T0 = performance.now();
const now = () => performance.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = (o) => JSON.stringify(o);
const idOf = (x) => (x && typeof x === 'object' ? x.id : x) ?? null;
const scrub = (s) => String(s).split(KEY).join('[REDACTED_KEY]').replace(/\b(sk|rk)_(test|live)_[A-Za-z0-9]+/g, '[REDACTED_KEY]');
const stamp = () => `+${((now() - T0) / 1000).toFixed(1).padStart(5)}s`;
const out = (s) => console.log(scrub(`${stamp()} ${s}`));
const line = (item, ok, msg, ms) => out(`[${item}] ${ok ? 'PASS' : 'FAIL'} ${msg}${ms != null ? ` (${Math.round(ms)}ms)` : ''}`);
const note = (item, msg) => out(`[${item}] .... ${msg}`);
const SUMMARY = {};

function errStr(e) {
  if (!e) return 'unknown error';
  const o = {
    type: e.type, code: e.code, decline_code: e.decline_code, param: e.param, status: e.statusCode,
    message: e.message, request_id: e.requestId,
    pi_status: e.payment_intent?.status, pi_last_error: e.payment_intent?.last_payment_error?.message,
  };
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null) delete o[k];
  return j(o);
}

async function call(item, label, fn, fmt) {
  const t = now();
  try {
    const r = await fn();
    const ms = now() - t;
    line(item, true, `${label}${fmt ? ' ' + fmt(r) : ''}`, ms);
    return { ok: true, r, ms };
  } catch (e) {
    const ms = now() - t;
    line(item, false, `${label} ERROR ${errStr(e)}`, ms);
    return { ok: false, e, ms, err: errStr(e) };
  }
}

const creditFields = (o) => { const r = {}; for (const k of Object.keys(o ?? {})) if (/credit/i.test(k)) r[k] = o[k]; return r; };
const fmtLines = (inv) => (inv?.lines?.data ?? []).map((l) => ({
  description: l.description, quantity: l.quantity, amount: l.amount, currency: l.currency,
  unit_amount_decimal: l.pricing?.unit_amount_decimal, price: l.pricing?.price_details?.price,
  period: l.period, pretax_credit_amounts: l.pretax_credit_amounts,
}));
const fmtInv = (inv) => ({
  id: inv.id, status: inv.status, billing_reason: inv.billing_reason, collection_method: inv.collection_method,
  auto_advance: inv.auto_advance, automatically_finalizes_at: inv.automatically_finalizes_at, created: inv.created,
  currency: inv.currency, subtotal: inv.subtotal, total: inv.total,
  amount_due: inv.amount_due, amount_paid: inv.amount_paid, amount_remaining: inv.amount_remaining,
  credit_fields: creditFields(inv), hosted_invoice_url_present: !!inv.hosted_invoice_url,
  invoice_pdf_present: !!inv.invoice_pdf, lines: fmtLines(inv),
});
const fmtSub = (s) => `id=${s.id} status=${s.status} currency=${s.currency} collection_method=${s.collection_method}` +
  ` billing_mode=${j(s.billing_mode)} latest_invoice=${s.latest_invoice ? j(typeof s.latest_invoice === 'object'
    ? { id: s.latest_invoice.id, status: s.latest_invoice.status, total: s.latest_invoice.total, billing_reason: s.latest_invoice.billing_reason }
    : s.latest_invoice) : null} pending_setup_intent=${idOf(s.pending_setup_intent)}`;

const ADDR = {
  US: { line1: '510 Townsend St', city: 'San Francisco', state: 'CA', postal_code: '94103', country: 'US' },
  GB: { line1: '1 Kingsway', city: 'London', postal_code: 'WC2B 6XD', country: 'GB' },
  SG: { line1: '1 Raffles Place', city: 'Singapore', postal_code: '048616', country: 'SG' },
};
const mkCustomer = (cc, tag, person) => stripe.customers.create({
  name: `Tab smoke ${person}`,
  email: `tab-smoke-${cc.toLowerCase()}-${tag}-${TS}@example.com`,
  address: ADDR[cc],
  description: `Tab smoke ${cc} ${tag} ${TS}`,
  metadata: META,
});

// state shared across items
let meter = null;
let usageProduct = null;
let packPrice = null;
const meteredByCurrency = {}; // currency -> { price, viaCurrencyOptions }
const METERED_UNIT = { usd: '0.5', gbp: '0.4', sgd: '0.65' };
let mainSubParams = {};
const createdSubs = []; // { id, closed }
let lastHeaders = null;
const SUMMARY_START = Math.floor(TS / 60) * 60 - 60;
let summaryEndMode = 0; // 0: next minute boundary + 60s, 1: next minute boundary, 2: current minute boundary

async function mkMeteredPrice(currency, withOptions) {
  const params = {
    product: usageProduct.id,
    nickname: `Tab smoke metered ${currency}${withOptions ? '+options' : ''} ${TS}`,
    currency,
    unit_amount_decimal: METERED_UNIT[currency],
    billing_scheme: 'per_unit',
    recurring: { interval: 'month', usage_type: 'metered', meter: meter.id },
    metadata: META,
  };
  if (withOptions) params.currency_options = { gbp: { unit_amount_decimal: '0.4' }, sgd: { unit_amount_decimal: '0.65' } };
  return stripe.prices.create(params);
}

async function mkSub(cus, currency, extra = mainSubParams) {
  const m = meteredByCurrency[currency];
  const params = {
    customer: cus.id, items: [{ price: m.price }], description: `Tab smoke tab ${TS}`,
    metadata: META, expand: ['latest_invoice'], ...extra,
  };
  if (m.viaCurrencyOptions) params.currency = currency;
  const sub = await stripe.subscriptions.create(params);
  createdSubs.push({ id: sub.id, closed: false });
  return sub;
}
const markClosed = (id) => { const s = createdSubs.find((x) => x.id === id); if (s) s.closed = true; };

const BALANCE_FILTER = { type: 'applicability_scope', applicability_scope: { price_type: 'metered' } };
const creditBalance = (cusId) => stripe.billing.creditBalanceSummaries.retrieve({ customer: cusId, filter: BALANCE_FILTER });
const availOf = (s) => (s?.balances ?? []).map((b) => ({ available: b.available_balance?.monetary, ledger: b.ledger_balance?.monetary }));
const availValue = (s) => s?.balances?.[0]?.available_balance?.monetary?.value ?? null;

const mkGrant = (cus, currency, value) => stripe.billing.creditGrants.create({
  customer: cus.id,
  name: 'Tab smoke pack',
  amount: { type: 'monetary', monetary: { currency, value } },
  category: 'paid',
  applicability_config: { scope: { price_type: 'metered' } },
  metadata: META,
});

async function eventSummaryTotal(cusId) {
  for (;;) {
    const minute = Math.floor(Date.now() / 1000 / 60) * 60;
    const end = summaryEndMode === 0 ? minute + 120 : summaryEndMode === 1 ? minute + 60 : minute;
    try {
      const res = await stripe.billing.meters.listEventSummaries(meter.id, { customer: cusId, start_time: SUMMARY_START, end_time: end, limit: 100 });
      return { total: res.data.reduce((a, d) => a + d.aggregated_value, 0), rows: res.data.length };
    } catch (e) {
      if (summaryEndMode < 2 && /end_time/i.test(`${e.param} ${e.message}`)) {
        note('6', `listEventSummaries end_time mode ${summaryEndMode} rejected: ${errStr(e)} -> trying next mode`);
        summaryEndMode++;
        continue;
      }
      throw e;
    }
  }
}

const usageLine = (inv, priceId) => {
  const lines = inv?.lines?.data ?? [];
  return lines.find((l) => l.pricing?.price_details?.price === priceId) ?? lines[0] ?? null;
};

// identifier is Stripe's dedupe key for meter events: it must be unique per event (idTag keeps separate batches apart)
async function sendEvents(item, label, cus, values = [400, 400], idTag = 'e') {
  const ms = []; const events = [];
  for (let i = 0; i < values.length; i++) {
    const r = await call(item, `${label} meterEvents.create #${i + 1} value=${values[i]}`, () => stripe.billing.meterEvents.create({
      event_name: meter.event_name,
      payload: { stripe_customer_id: cus.id, value: String(values[i]) },
      identifier: `tab_smoke_${TS}_${cus.id}_${idTag}${i + 1}`,
    }), (e) => `identifier=${e.identifier} timestamp=${e.timestamp} created=${e.created}`);
    ms.push(Math.round(r.ms));
    if (!r.ok) return { ok: false, ms, events };
    events.push(r.r);
  }
  return { ok: true, ms, events, tRef: now() };
}

// a call that is SUPPOSED to be rejected: prints the exact error as a PASS
async function expectError(item, label, fn) {
  const t = now();
  try {
    await fn();
    line(item, false, `${label} was expected to be rejected but SUCCEEDED`, now() - t);
    return null;
  } catch (e) {
    line(item, true, `${label} rejected as expected: ${errStr(e)}`, now() - t);
    return errStr(e);
  }
}

// expectQty may be a number or a list of acceptable quantities; expectAmount null = do not check the amount
async function pollUsage({ item, label, cus, sub, priceId, expectQty, expectAmount, expectSummary = expectQty, tRef, maxSec = 120, intervalMs = 2000 }) {
  const qtyOk = (q) => (Array.isArray(expectQty) ? expectQty.includes(q) : q === expectQty);
  const r = { summarySec: null, previewSec: null, summaryLast: null, previewLast: null, preview: null, lastPreview: null, polls: 0, summaryErr: null, previewErr: null };
  let lastSig = '';
  for (;;) {
    if ((now() - tRef) / 1000 > maxSec) break;
    if (r.summarySec != null && r.previewSec != null) break;
    const iterStart = now();
    r.polls++;
    const [s, p] = await Promise.all([
      r.summarySec == null ? eventSummaryTotal(cus.id).then((v) => ({ v })).catch((e) => ({ e })) : null,
      r.previewSec == null ? stripe.invoices.createPreview({ customer: cus.id, subscription: sub.id }).then((v) => ({ v })).catch((e) => ({ e })) : null,
    ]);
    const t = (now() - tRef) / 1000;
    if (s) {
      if (s.e) { if (!r.summaryErr) { r.summaryErr = errStr(s.e); line(item, false, `${label} meters.listEventSummaries ERROR ${r.summaryErr}`); } }
      else { r.summaryLast = s.v.total; if (s.v.total === expectSummary) r.summarySec = +t.toFixed(1); }
    }
    if (p) {
      if (p.e) { if (!r.previewErr) { r.previewErr = errStr(p.e); line(item, false, `${label} invoices.createPreview ERROR ${r.previewErr}`); } }
      else {
        const l = usageLine(p.v, priceId);
        r.previewLast = l ? { quantity: l.quantity, amount: l.amount } : null;
        r.lastPreview = p.v;
        if (l && qtyOk(l.quantity) && (expectAmount == null || l.amount === expectAmount)) { r.previewSec = +t.toFixed(1); r.preview = p.v; }
      }
    }
    const sig = `${r.summaryLast}|${j(r.previewLast)}`;
    if (sig !== lastSig) { note(item, `${label} t=${t.toFixed(1)}s after last event: summary_total=${r.summaryLast} preview_usage_line=${j(r.previewLast)}`); lastSig = sig; }
    if (r.summarySec != null && r.previewSec != null) break;
    await sleep(Math.max(0, intervalMs - (now() - iterStart)));
  }
  return r;
}

// cancel(invoice_now) -> find invoice -> (optionally hold the draft) -> finalize -> balance
// mode 'immediate'    : finalize straight after cancel
// mode 'watch'        : leave the draft for watchSec, re-reading it every 3s, then finalize
// mode 'when-summary' : leave the draft until the meter's event summaries show expectSummary, then finalize at once
async function closeTab({ item, label, cus, sub, mode = 'immediate', watchSec = 60, expectQty, expectSummary = expectQty, expectBalanceAfter, tRef }) {
  const R = { label };
  const creationInvoiceId = idOf(sub.latest_invoice);
  const tClose = now();
  const c = await call(item, `${label} subscriptions.cancel(id,{invoice_now:true})`, () => stripe.subscriptions.cancel(sub.id, { invoice_now: true }),
    (s) => `sub_status=${s.status} start_date=${s.start_date} ended_at=${s.ended_at} latest_invoice=${idOf(s.latest_invoice)} (creation invoice was ${creationInvoiceId})`);
  R.cancelMs = Math.round(c.ms);
  if (!c.ok) { R.error = c.err; return R; }
  markClosed(sub.id);
  R.startDate = c.r.start_date; R.endedAt = c.r.ended_at;
  const l = await call(item, `${label} invoices.list({customer})`, () => stripe.invoices.list({ customer: cus.id, limit: 10 }),
    (x) => j(x.data.map((i) => ({ id: i.id, status: i.status, billing_reason: i.billing_reason, total: i.total, amount_due: i.amount_due }))));
  R.listMs = Math.round(l.ms);
  let finalId = idOf(c.r.latest_invoice);
  if (finalId === creationInvoiceId) finalId = null;
  if (!finalId && l.ok) finalId = l.r.data.find((i) => i.id !== creationInvoiceId)?.id ?? null;
  if (!finalId) { line(item, false, `${label} no closing invoice was generated by cancel(invoice_now)`); R.closingInvoice = null; return R; }
  const g = await call(item, `${label} closing invoice right after cancel`, () => stripe.invoices.retrieve(finalId), (i) => j(fmtInv(i)));
  let inv = g.r;
  R.statusAfterCancel = inv?.status;
  R.qtyAfterCancel = usageLine(inv, meteredByCurrency[inv?.currency]?.price)?.quantity ?? null;
  R.totalAfterCancel = inv?.total;
  if (inv?.status === 'draft') {
    // what does the credit balance say while the credits only sit on a DRAFT invoice?
    const bd = await call(item, `${label} credit balance while closing invoice is still draft`, () => creditBalance(cus.id), (s) => `available/ledger=${j(availOf(s))}`);
    if (bd.ok) R.balanceWhileDraft = { available: availValue(bd.r), ledger: bd.r.balances?.[0]?.ledger_balance?.monetary?.value ?? null };
  }

  if (mode === 'watch' && inv?.status === 'draft') {
    const tW = now();
    let sig = j(fmtLines(inv));
    R.draftChangedSec = null;
    while ((now() - tW) / 1000 < watchSec) {
      await sleep(3000);
      let cur = null;
      try { cur = await stripe.invoices.retrieve(finalId); } catch (e) { note(item, `${label} draft retrieve error ${errStr(e)}`); continue; }
      const s2 = j(fmtLines(cur));
      if (s2 !== sig || cur.status !== inv.status) {
        sig = s2; inv = cur;
        R.draftChangedSec = +((now() - tW) / 1000).toFixed(1);
        note(item, `${label} draft changed at t=${R.draftChangedSec}s: status=${cur.status} total=${cur.total} lines=${s2}`);
        if (usageLine(cur)?.quantity === expectQty || cur.status !== 'draft') break;
      }
    }
    if (R.draftChangedSec == null) note(item, `${label} draft invoice did NOT change during ${watchSec}s watch (lines=${sig})`);
    R.qtyAfterWatch = usageLine(inv)?.quantity ?? null;
  }

  if (mode === 'when-summary' && inv?.status === 'draft') {
    const tW = now();
    let total = null; let draftQty = R.qtyAfterCancel;
    R.summaryReadySec = null;
    while ((now() - tW) / 1000 < watchSec) {
      const it = now();
      const [s, d] = await Promise.all([
        eventSummaryTotal(cus.id).then((v) => v.total).catch(() => null),
        stripe.invoices.retrieve(finalId).catch(() => null),
      ]);
      if (d) {
        const q = usageLine(d)?.quantity ?? null;
        if (q !== draftQty || d.status !== 'draft') note(item, `${label} draft re-read changed at t=${((now() - tW) / 1000).toFixed(1)}s: status=${d.status} usage qty ${draftQty} -> ${q} total=${d.total}`);
        draftQty = q; inv = d;
      }
      if (s != null) total = s;
      if (s === expectSummary) { R.summaryReadySec = +((now() - (tRef ?? tW)) / 1000).toFixed(1); break; }
      if (d && d.status !== 'draft') break;
      await sleep(Math.max(0, 2000 - (now() - it)));
    }
    R.draftQtyWhenSummaryReady = draftQty;
    note(item, `${label} meter summaries total=${total} (wanted ${expectSummary}) ${R.summaryReadySec != null ? `reached ${R.summaryReadySec}s after last event` : `NOT reached within ${watchSec}s`}; draft invoice re-read at that moment still shows usage qty=${draftQty} -> finalizing now`);
  }

  if (inv?.status === 'draft') {
    const f = await call(item, `${label} invoices.finalizeInvoice`, () => stripe.invoices.finalizeInvoice(finalId), (i) => j(fmtInv(i)));
    R.finalizeMs = Math.round(f.ms);
    if (f.ok) inv = f.r; else R.finalizeError = f.err;
    if (f.ok && inv.status === 'open') {
      await sleep(2500);
      const again = await call(item, `${label} invoice 2.5s after finalize`, () => stripe.invoices.retrieve(finalId),
        (i) => `status=${i.status} total=${i.total} amount_due=${i.amount_due} amount_paid=${i.amount_paid} amount_remaining=${i.amount_remaining}`);
      if (again.ok) inv = again.r;
    }
  } else {
    note(item, `${label} closing invoice was not draft (status=${inv?.status}); no finalize call needed`);
  }
  R.finalStatus = inv?.status;
  R.finalQty = usageLine(inv)?.quantity ?? null;
  R.finalTotal = inv?.total; R.finalSubtotal = inv?.subtotal;
  R.finalAmountDue = inv?.amount_due; R.finalAmountPaid = inv?.amount_paid;
  R.creditApplied = (inv?.total_pretax_credit_amounts ?? []).reduce((a, x) => a + (x.amount ?? 0), 0);
  R.invoiceId = finalId;

  // credit balance after close (poll up to 20s for the expected value)
  const tB = now();
  let bal = null; let balMs = null; let tries = 0;
  for (;;) {
    tries++;
    const t = now();
    try { bal = await creditBalance(cus.id); balMs = now() - t; } catch (e) { line(item, false, `${label} creditBalanceSummaries.retrieve ERROR ${errStr(e)}`); break; }
    if (expectBalanceAfter == null || availValue(bal) === expectBalanceAfter || (now() - tB) / 1000 > 20) break;
    await sleep(2000);
  }
  R.balanceAfter = availValue(bal);
  R.balanceSettledSec = +((now() - tB) / 1000).toFixed(1);
  line(item, expectBalanceAfter == null || R.balanceAfter === expectBalanceAfter,
    `${label} credit balance after close available=${j(availOf(bal))} expected=${expectBalanceAfter} (reads=${tries}, settled ${R.balanceSettledSec}s after finalize)`, balMs);
  R.closeTotalMs = Math.round(now() - tClose);
  return R;
}

// ---------- main ----------
async function main() {
  out(`Tab sandbox smoke run ts=${TS} sdk=stripe-node ${Stripe.PACKAGE_VERSION} sdk_api_version=${Stripe.API_VERSION}`);

  // 0. account sanity (read-only)
  const acct = await call('0', 'GET /v1/account', () => stripe.rawRequest('GET', '/v1/account'),
    (a) => `country=${a.country} default_currency=${a.default_currency} charges_enabled=${a.charges_enabled}`);
  if (acct.ok) lastHeaders = acct.r.lastResponse?.headers ?? null;

  // 1. Billing meter
  const m1 = await call('1', 'billing.meters.create', () => stripe.billing.meters.create({
    display_name: `Tab smoke units ${TS}`,
    event_name: `tab_smoke_units_${TS}`,
    default_aggregation: { formula: 'sum' },
    customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
    value_settings: { event_payload_key: 'value' },
  }), (m) => `id=${m.id} event_name=${m.event_name} status=${m.status} default_aggregation=${j(m.default_aggregation)} customer_mapping=${j(m.customer_mapping)} value_settings=${j(m.value_settings)} event_time_window=${m.event_time_window}`);
  if (!m1.ok) throw new Error('meter creation failed; cannot continue');
  meter = m1.r;
  lastHeaders = meter.lastResponse?.headers ?? lastHeaders;

  // 2. Product + metered price with currency_options
  const pr = await call('2', 'products.create (usage)', () => stripe.products.create({ name: `Tab smoke usage ${TS}`, metadata: META }), (p) => `id=${p.id}`);
  if (!pr.ok) throw new Error('product creation failed');
  usageProduct = pr.r;
  const p2 = await call('2', 'prices.create metered usd unit_amount_decimal=0.5 + currency_options{gbp:0.4,sgd:0.65}', () => mkMeteredPrice('usd', true),
    (p) => `id=${p.id} currency=${p.currency} unit_amount=${p.unit_amount} unit_amount_decimal=${p.unit_amount_decimal} recurring=${j(p.recurring)}`);
  if (p2.ok) {
    for (const c of ['usd', 'gbp', 'sgd']) meteredByCurrency[c] = { price: p2.r.id, viaCurrencyOptions: c !== 'usd' };
    await call('2', 'prices.retrieve expand currency_options', () => stripe.prices.retrieve(p2.r.id, { expand: ['currency_options'] }),
      (p) => `currency_options=${j(Object.fromEntries(Object.entries(p.currency_options ?? {}).map(([k, v]) => [k, { unit_amount: v.unit_amount, unit_amount_decimal: v.unit_amount_decimal }])))}`);
  } else {
    note('2', 'currency_options rejected on metered price -> falling back to one price per currency');
    for (const c of ['usd', 'gbp', 'sgd']) {
      const pc = await call('2', `prices.create metered ${c} unit_amount_decimal=${METERED_UNIT[c]} (separate price)`, () => mkMeteredPrice(c, false), (p) => `id=${p.id} unit_amount_decimal=${p.unit_amount_decimal}`);
      if (pc.ok) meteredByCurrency[c] = { price: pc.r.id, viaCurrencyOptions: false };
    }
  }
  SUMMARY.meteredCurrencyOptionsAccepted = p2.ok;

  // 3. One-time credit pack price
  const pp = await call('3', 'products.create (pack)', () => stripe.products.create({ name: `Tab smoke credit pack ${TS}`, metadata: META }), (p) => `id=${p.id}`);
  if (pp.ok) {
    const p3 = await call('3', 'prices.create one-time usd 500 + currency_options{gbp:400,sgd:650}', () => stripe.prices.create({
      product: pp.r.id, nickname: `Tab smoke pack ${TS}`, currency: 'usd', unit_amount: 500,
      currency_options: { gbp: { unit_amount: 400 }, sgd: { unit_amount: 650 } },
      metadata: META, expand: ['currency_options'],
    }), (p) => `id=${p.id} type=${p.type} unit_amount=${p.unit_amount} currency_options=${j(Object.fromEntries(Object.entries(p.currency_options ?? {}).map(([k, v]) => [k, v.unit_amount])))}`);
    if (p3.ok) packPrice = p3.r;
  }

  // 4. Customers + subscriptions (metered price only, no payment method)
  const subVariants = [
    { key: 'default', params: {} },
    { key: 'send_invoice+days_until_due:30', params: { collection_method: 'send_invoice', days_until_due: 30 } },
    { key: 'payment_behavior:default_incomplete', params: { payment_behavior: 'default_incomplete' } },
  ];
  let cusUS = null; let subUS = null;
  const people = ['Jenny Rosen', 'Sam Carter', 'Dana Whitfield'];
  for (let i = 0; i < subVariants.length; i++) {
    const v = subVariants[i];
    const c = await call('4', `customers.create US (${v.key})`, () => mkCustomer('US', `v${i}`, people[i]), (x) => `id=${x.id} name="${x.name}" country=${x.address?.country}`);
    if (!c.ok) continue;
    const s = await call('4', `subscriptions.create US usd [${v.key}]`, () => mkSub(c.r, 'usd', v.params), fmtSub);
    SUMMARY[`sub_${v.key}`] = s.ok ? s.r.status : `ERROR ${s.err}`;
    if (s.ok && s.r.status === 'active' && !subUS) { cusUS = c.r; subUS = s.r; mainSubParams = v.params; note('4', `main US flow uses variant [${v.key}]`); }
  }
  if (!subUS) throw new Error('no subscription variant produced an active subscription');

  const intl = {};
  for (const [cc, currency, person] of [['GB', 'gbp', 'Oliver Bennett'], ['SG', 'sgd', 'Wei Ling Tan']]) {
    const c = await call('4', `customers.create ${cc}`, () => mkCustomer(cc, 'main', person), (x) => `id=${x.id} country=${x.address?.country}`);
    if (!c.ok) continue;
    let s = await call('4', `subscriptions.create ${cc} currency=${currency}${meteredByCurrency[currency]?.viaCurrencyOptions ? ' (via price currency_options)' : ' (separate price)'}`, () => mkSub(c.r, currency), fmtSub);
    if (!s.ok && meteredByCurrency[currency]?.viaCurrencyOptions) {
      const pc = await call('4', `fallback prices.create metered ${currency} (separate price)`, () => mkMeteredPrice(currency, false), (p) => `id=${p.id}`);
      if (pc.ok) {
        meteredByCurrency[currency] = { price: pc.r.id, viaCurrencyOptions: false };
        s = await call('4', `subscriptions.create ${cc} ${currency} (separate price)`, () => mkSub(c.r, currency), fmtSub);
      }
    }
    SUMMARY[`sub_${currency}`] = s.ok ? s.r.status : `ERROR ${s.err}`;
    if (s.ok) intl[currency] = { cus: c.r, sub: s.r, cc };
  }

  // 5. Credit grant + balance summary
  const g5 = await call('5', 'billing.creditGrants.create usd 500 paid scope.price_type=metered', () => mkGrant(cusUS, 'usd', 500),
    (g) => `id=${g.id} amount=${j(g.amount)} category=${g.category} applicability_config=${j(g.applicability_config)} effective_at=${g.effective_at} expires_at=${g.expires_at} priority=${g.priority}`);
  await expectError('5', 'creditBalanceSummaries.retrieve({customer}) with NO filter', () => stripe.billing.creditBalanceSummaries.retrieve({ customer: cusUS.id }));
  const b5 = await call('5', `creditBalanceSummaries.retrieve({customer, filter:${j(BALANCE_FILTER)}})`, () => creditBalance(cusUS.id), (s) => `available=${j(availOf(s))}`);
  if (g5.ok) await call('5', 'creditBalanceSummaries.retrieve filter {type:credit_grant}', () => stripe.billing.creditBalanceSummaries.retrieve({ customer: cusUS.id, filter: { type: 'credit_grant', credit_grant: g5.r.id } }), (s) => `available=${j(availOf(s))}`);
  SUMMARY.balanceAfterGrant = b5.ok ? availValue(b5.r) : null;

  // 6. Meter events + aggregation latency (cold meter: created seconds ago)
  const priceUSD = meteredByCurrency.usd.price;
  const ev = await sendEvents('6', 'US', cusUS);
  let poll = null;
  if (ev.ok) {
    // idempotency probe: same identifier again (must NOT be counted twice -> summaries must still end at 800)
    await expectError('6', 'meterEvents.create with an identifier that was already used', () => stripe.billing.meterEvents.create({
      event_name: meter.event_name, payload: { stripe_customer_id: cusUS.id, value: '400' }, identifier: ev.events[0].identifier,
    }));
    poll = await pollUsage({ item: '6', label: 'US', cus: cusUS, sub: subUS, priceId: priceUSD, expectQty: 800, expectAmount: 400, tRef: ev.tRef });
    line('6', poll.summarySec != null, `(a) meter event summaries show 800 after ${poll.summarySec}s (last seen ${poll.summaryLast}; polls=${poll.polls}; meter age at send ~${Math.round((Date.now() / 1000) - meter.created - (now() - ev.tRef) / 1000)}s)`);
    line('6', poll.previewSec != null, `(b) invoices.createPreview shows usage line qty 800 / amount 400 after ${poll.previewSec}s (last seen ${j(poll.previewLast)})`);
    SUMMARY.item6 = { eventMs: ev.ms, summarySec: poll.summarySec, previewSec: poll.previewSec, summaryLast: poll.summaryLast, previewLast: poll.previewLast };
  }

  // 7. Preview details
  const pv = poll?.preview ?? poll?.lastPreview;
  if (pv) {
    line('7', true, `preview total=${pv.total} subtotal=${pv.subtotal} amount_due=${pv.amount_due} amount_paid=${pv.amount_paid} amount_remaining=${pv.amount_remaining} status=${pv.status} billing_reason=${pv.billing_reason}`);
    note('7', `preview credit fields: ${j(creditFields(pv))}`);
    for (const l of fmtLines(pv)) note('7', `preview line: ${j(l)}`);
    const applied = (pv.total_pretax_credit_amounts ?? []).reduce((a, x) => a + (x.amount ?? 0), 0);
    line('7', applied > 0, `preview shows credit grant applied: ${applied > 0 ? 'YES' : 'NO'} (sum total_pretax_credit_amounts=${applied})`);
    SUMMARY.item7 = { total: pv.total, amount_due: pv.amount_due, creditApplied: applied };
  } else {
    line('7', false, 'no preview available');
  }

  // 8. Close: cancel with invoice_now, finalize, balance
  const close8 = await closeTab({ item: '8', label: 'US', cus: cusUS, sub: subUS, mode: 'immediate', expectQty: 800, expectBalanceAfter: 100 });
  SUMMARY.item8 = close8;
  await call('8', 'creditBalanceTransactions.list({customer})', () => stripe.billing.creditBalanceTransactions.list({ customer: cusUS.id, limit: 10 }),
    (l) => j(l.data.map((t) => ({ id: t.id, type: t.type, credit: t.credit?.amount?.monetary, debit: t.debit?.amount?.monetary, invoice: t.debit?.credits_applied?.invoice }))));

  // 9. Variants: cancel immediately after sending events (no wait)  +  extras: GBP / SGD full flows on a warm meter
  async function variant9(key, mode, person) {
    const item = `9${key}`;
    const R = { mode };
    try {
      const c = await call(item, 'customers.create US', () => mkCustomer('US', `v9${key}`, person), (x) => `id=${x.id}`);
      const s = await call(item, 'subscriptions.create', () => mkSub(c.r, 'usd'), fmtSub);
      await call(item, 'creditGrants.create usd 500', () => mkGrant(c.r, 'usd', 500), (g) => `id=${g.id}`);
      const e = await sendEvents(item, 'no-wait', c.r);
      if (!e.ok) return R;
      Object.assign(R, await closeTab({ item, label: `no-wait/${mode}`, cus: c.r, sub: s.r, mode, watchSec: 150, expectQty: 800, expectBalanceAfter: null, tRef: e.tRef }));
      // prove the usage did get aggregated eventually
      const tW = now(); let total = null;
      while ((now() - tW) / 1000 < 90) {
        try { total = (await eventSummaryTotal(c.r.id)).total; } catch { /* ignore */ }
        if (total === 800) break;
        await sleep(3000);
      }
      R.meterTotalEventually = total;
      R.meterTotalSec = +((now() - e.tRef) / 1000).toFixed(1);
      const included = R.finalQty === 800;
      line(item, included, `RESULT mode=${mode}: invoice status=${R.finalStatus} usage qty on invoice right after cancel=${R.qtyAfterCancel}, on final invoice=${R.finalQty} (subtotal=${R.finalSubtotal}, credits applied=${R.creditApplied}, total=${R.finalTotal}); meter summaries eventually=${total} (~${R.meterTotalSec}s after last event); credit balance after=${R.balanceAfter} -> usage ${included ? 'INCLUDED' : 'MISSED'}`);
    } catch (err) {
      line(item, false, `variant crashed: ${errStr(err)}`);
    }
    return R;
  }

  async function currencyFlow(currency, grantValue, expectAmount, expectBalanceAfter) {
    const item = `X-${currency}`;
    const R = {};
    const f = intl[currency];
    if (!f) { line(item, false, 'no active subscription for this currency; skipped'); return R; }
    try {
      await call(item, `creditGrants.create ${currency} ${grantValue}`, () => mkGrant(f.cus, currency, grantValue), (g) => `id=${g.id} amount=${j(g.amount)}`);
      const b = await call(item, 'creditBalanceSummaries.retrieve', () => creditBalance(f.cus.id), (s) => `available=${j(availOf(s))}`);
      R.balanceAfterGrant = b.ok ? availValue(b.r) : null;
      const e = await sendEvents(item, f.cc, f.cus);
      if (!e.ok) return R;
      const p = await pollUsage({ item, label: `${f.cc} warm-meter`, cus: f.cus, sub: f.sub, priceId: meteredByCurrency[currency].price, expectQty: 800, expectAmount, tRef: e.tRef });
      R.summarySec = p.summarySec; R.previewSec = p.previewSec; R.previewLast = p.previewLast;
      line(item, p.summarySec != null && p.previewSec != null, `warm meter latency: summaries=800 after ${p.summarySec}s, preview qty 800 / amount ${expectAmount} after ${p.previewSec}s (last ${j(p.previewLast)})`);
      const pvx = p.preview ?? p.lastPreview;
      if (pvx) note(item, `preview total=${pvx.total} amount_due=${pvx.amount_due} credit=${j(creditFields(pvx))} lines=${j(fmtLines(pvx))}`);
      Object.assign(R, await closeTab({ item, label: f.cc, cus: f.cus, sub: f.sub, mode: 'immediate', expectQty: 800, expectBalanceAfter }));
    } catch (err) {
      line(item, false, `flow crashed: ${errStr(err)}`);
    }
    return R;
  }

  // 9c: which event timestamps does the closing invoice include relative to the cancel second? (binary-coded values)
  async function variant9c() {
    const item = '9c';
    const R = {};
    try {
      const c = await call(item, 'customers.create US', () => mkCustomer('US', 'v9c', 'Riley Quinn'), (x) => `id=${x.id}`);
      const s = await call(item, 'subscriptions.create', () => mkSub(c.r, 'usd'), fmtSub);
      await call(item, 'creditGrants.create usd 500', () => mkGrant(c.r, 'usd', 500), (g) => `id=${g.id}`);
      await sleep(2200); // so that T-1 is inside the subscription
      const T = Math.floor(Date.now() / 1000);
      const offsets = [-1, 0, 1, 2, 3, 4];
      const values = [1, 2, 4, 8, 16, 32];
      const t = now();
      const res = await Promise.allSettled(offsets.map((o, i) => stripe.billing.meterEvents.create({
        event_name: meter.event_name,
        payload: { stripe_customer_id: c.r.id, value: String(values[i]) },
        identifier: `tab_smoke_${TS}_${c.r.id}_b${i}`,
        timestamp: T + o,
      })));
      const bad = res.filter((x) => x.status === 'rejected').map((x) => errStr(x.reason));
      line(item, bad.length === 0, `6 meter events sent in parallel with explicit timestamps T-1..T+4 (T=${T}), values 1,2,4,8,16,32 ${bad.length ? 'ERRORS ' + bad.join(' | ') : ''}`, now() - t);
      const tRef = now();
      Object.assign(R, await closeTab({ item, label: 'boundary', cus: c.r, sub: s.r, mode: 'when-summary', watchSec: 150, expectQty: 63, expectBalanceAfter: null, tRef }));
      const qty = R.finalQty ?? 0;
      const rel = (x) => `T${x - T >= 0 ? '+' : ''}${x - T}`;
      const included = offsets.filter((o, i) => qty & values[i]).map((o) => `T${o >= 0 ? '+' : ''}${o}`);
      R.T = T; R.included = included;
      line(item, true, `RESULT sub start_date=${rel(R.startDate)} ended_at=${rel(R.endedAt)}; closing invoice usage qty=${qty} => included event timestamps [${included.join(' ')}] of [T-1 T+0 T+1 T+2 T+3 T+4]; line amount=${R.finalSubtotal} for qty ${qty} at 0.5c (rounding check)`);
    } catch (err) {
      line(item, false, `variant crashed: ${errStr(err)}`);
    }
    return R;
  }

  // X-reopen: second tab for the SAME customer after the first one was closed (100c credit left over)
  async function reopenFlow() {
    const item = 'X-reopen';
    const R = {};
    try {
      const s = await call(item, 'subscriptions.create #2 for the same US customer', () => mkSub(cusUS, 'usd'), fmtSub);
      if (!s.ok) return R;
      const e = await sendEvents(item, 'US tab#2', cusUS, [400], 'r');
      if (!e.ok) return R;
      const tab1EventTs = ev.events?.[0]?.timestamp;
      const sameMinuteAsTab1Usage = tab1EventTs != null && Math.floor(tab1EventTs / 60) === Math.floor(s.r.start_date / 60);
      note(item, `tab#2 start_date=${s.r.start_date} (minute starts ${Math.floor(s.r.start_date / 60) * 60}); tab#1 usage event timestamp=${tab1EventTs}; tab#2 opened in the same wall-clock minute as tab#1's usage: ${sameMinuteAsTab1Usage}`);
      const p = await pollUsage({ item, label: 'US tab#2', cus: cusUS, sub: s.r, priceId: priceUSD, expectQty: [400, 1200], expectAmount: null, expectSummary: 1200, tRef: e.tRef });
      R.summarySec = p.summarySec; R.previewSec = p.previewSec; R.previewLast = p.previewLast; R.sameMinuteAsTab1Usage = sameMinuteAsTab1Usage;
      const q = p.previewLast?.quantity;
      line(item, q === 400, `tab#2 preview usage qty=${q} amount=${p.previewLast?.amount} after ${p.previewSec}s (true tab#2 usage is 400; meter summaries for both tabs = ${p.summaryLast}) -> ${q === 400 ? 'only the new usage is billed' : 'tab#1 usage LEAKED into tab#2'}`);
      const pvx = p.preview ?? p.lastPreview;
      if (pvx) note(item, `preview total=${pvx.total} amount_due=${pvx.amount_due} credit=${j(creditFields(pvx))} lines=${j(fmtLines(pvx))}`);
      Object.assign(R, await closeTab({ item, label: 'US tab#2', cus: cusUS, sub: s.r, mode: 'immediate', expectQty: q, expectBalanceAfter: 0 }));
      line(item, R.creditApplied === 100, `leftover credit carried into tab#2: applied=${R.creditApplied} (expected 100), invoice status=${R.finalStatus} subtotal=${R.finalSubtotal} amount_due=${R.finalAmountDue}`);
    } catch (err) {
      line(item, false, `flow crashed: ${errStr(err)}`);
    }
    return R;
  }

  // X-leak: two tabs for one customer inside the SAME wall-clock minute. Is usage billed twice?
  // X-leakfix: same, but tab#2 is only opened after the next UTC minute boundary (the mitigation).
  async function leakFlow(waitForNextMinute = false) {
    const item = waitForNextMinute ? 'X-leakfix' : 'X-leak';
    const R = {};
    try {
      const c = await call(item, 'customers.create US', () => mkCustomer('US', waitForNextMinute ? 'leakfix' : 'leak', waitForNextMinute ? 'Casey Morgan' : 'Jordan Ellis'), (x) => `id=${x.id}`);
      await call(item, 'creditGrants.create usd 500', () => mkGrant(c.r, 'usd', 500), (g) => `id=${g.id}`);
      const secOfMin = () => (Date.now() / 1000) % 60;
      if (secOfMin() > 46) { const w = (61 - secOfMin()) * 1000; note(item, `waiting ${Math.round(w / 1000)}s so that every step fits in one wall-clock minute`); await sleep(w); }
      const s1 = await call(item, 'tab#1 subscriptions.create', () => mkSub(c.r, 'usd'), fmtSub);
      const e1 = await sendEvents(item, 'tab#1', c.r, [100], 'L1_');
      const c1 = await call(item, 'tab#1 subscriptions.cancel(id,{invoice_now:true})', () => stripe.subscriptions.cancel(s1.r.id, { invoice_now: true }),
        (s) => `status=${s.status} start_date=${s.start_date} ended_at=${s.ended_at} latest_invoice=${idOf(s.latest_invoice)}`);
      markClosed(s1.r.id);
      if (waitForNextMinute && c1.ok) {
        // mitigation: never start a subscription in the UTC minute in which the customer's previous one ended
        const boundaryMs = (Math.floor(c1.r.ended_at / 60) + 1) * 60 * 1000;
        const w = boundaryMs + 1500 - Date.now();
        if (w > 0) { note(item, `mitigation: waiting ${(w / 1000).toFixed(1)}s for the minute after tab#1 ended_at before opening tab#2`); await sleep(w); }
      }
      const s2 = await call(item, `tab#2 subscriptions.create (same customer, ${waitForNextMinute ? 'after the next minute boundary' : 'right away'})`, () => mkSub(c.r, 'usd'), fmtSub);
      const e2 = await sendEvents(item, 'tab#2', c.r, [7], 'L2_');
      if (!s1.ok || !e1.ok || !c1.ok || !s2.ok || !e2.ok) return R;
      const tsA = e1.events[0].timestamp; const tsB = e2.events[0].timestamp;
      R.sameMinute = Math.floor(c1.r.ended_at / 60) === Math.floor(s2.r.start_date / 60);
      note(item, `tab#1 [start ${s1.r.start_date}, end ${c1.r.ended_at}] event A=100 at ${tsA}; tab#2 start ${s2.r.start_date} event B=7 at ${tsB}; tab#1 ended in the minute starting ${Math.floor(c1.r.ended_at / 60) * 60}; tab#2 started in that same minute: ${R.sameMinute}`);
      const tW = now(); let total = null;
      while ((now() - tW) / 1000 < 150) {
        try { total = (await eventSummaryTotal(c.r.id)).total; } catch { /* ignore */ }
        if (total === 107) break;
        await sleep(2000);
      }
      note(item, `meter summaries total=${total} (wanted 107) ${((now() - e2.tRef) / 1000).toFixed(1)}s after event B`);
      const f1 = await call(item, 'tab#1 invoices.finalizeInvoice (true tab#1 usage = 100)', () => stripe.invoices.finalizeInvoice(idOf(c1.r.latest_invoice)), (i) => j(fmtInv(i)));
      const p2 = await call(item, 'tab#2 invoices.createPreview (true tab#2 usage = 7)', () => stripe.invoices.createPreview({ customer: c.r.id, subscription: s2.r.id }),
        (i) => j({ total: i.total, credit: creditFields(i), lines: fmtLines(i) }));
      const close2 = await closeTab({ item, label: 'tab#2', cus: c.r, sub: s2.r, mode: 'immediate', expectQty: 7, expectBalanceAfter: null });
      const q1 = f1.ok ? usageLine(f1.r)?.quantity : null; const q2 = close2.finalQty;
      R.tab1Qty = q1; R.tab2PreviewQty = p2.ok ? usageLine(p2.r)?.quantity : null; R.tab2Qty = q2; R.balanceAfter = close2.balanceAfter;
      line(item, q1 === 100 && q2 === 7, `RESULT true usage tab#1=100, tab#2=7 (107 total = 54c). Billed: tab#1 qty=${q1}, tab#2 qty=${q2} (${(q1 ?? 0) + (q2 ?? 0)} total). ${(q1 ?? 0) + (q2 ?? 0) > 107 ? 'DOUBLE-COUNTED: both invoices bill the whole minute' : 'no double counting'}; credit balance after both closes=${close2.balanceAfter} of 500`);
    } catch (err) {
      line(item, false, `flow crashed: ${errStr(err)}`);
    }
    return R;
  }

  const parallel = [];
  if (!SKIP_EXTRAS) {
    parallel.push(leakFlow(false).then((r) => { SUMMARY.leak = r; }));
    parallel.push(leakFlow(true).then((r) => { SUMMARY.leakfix = r; }));
  }
  if (!SKIP_VARIANTS) {
    parallel.push(variant9('a', 'immediate', 'Avery Stone').then((r) => { SUMMARY.item9a = r; }));
    parallel.push(variant9('b', 'when-summary', 'Morgan Blake').then((r) => { SUMMARY.item9b = r; }));
    parallel.push(variant9c().then((r) => { SUMMARY.item9c = r; }));
  }
  if (!SKIP_EXTRAS) {
    parallel.push(currencyFlow('gbp', 400, 320, 80).then((r) => { SUMMARY.gbp = r; }));   // credits cover usage: 800 x 0.4p = 320p of 400p
    parallel.push(currencyFlow('sgd', 300, 520, 0).then((r) => { SUMMARY.sgd = r; }));    // overage: 800 x 0.65c = 520c vs 300c credit
    parallel.push(reopenFlow().then((r) => { SUMMARY.reopen = r; }));                      // leftover 100c credit vs 200c new usage
  }
  await Promise.all(parallel);

  // 10. Checkout Sessions (payment mode) for the credit pack
  if (packPrice) {
    const targets = [['usd', cusUS], ['gbp', intl.gbp?.cus], ['sgd', intl.sgd?.cus]];
    for (const [currency, cus] of targets) {
      if (!cus) { line('10', false, `checkout ${currency}: no customer`); continue; }
      const s = await call('10', `checkout.sessions.create mode=payment currency=${currency}`, () => stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [{ price: packPrice.id, quantity: 1 }],
        currency,
        customer: cus.id,
        invoice_creation: { enabled: true },
        billing_address_collection: 'required',
        payment_intent_data: { description: 'Tab credit pack' },
        success_url: 'https://example.com/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: 'https://example.com/cancel',
        metadata: META,
      }), (x) => `id=${x.id.slice(0, 16)}... status=${x.status} payment_status=${x.payment_status} currency=${x.currency} amount_total=${x.amount_total} url_present=${!!x.url} url_host=${x.url ? new URL(x.url).host : null} payment_method_types=${j(x.payment_method_types)} invoice_creation.enabled=${x.invoice_creation?.enabled} customer_update=${j(x.customer_update ?? null)}`);
      SUMMARY[`checkout_${currency}`] = s.ok ? { status: s.r.status, url: !!s.r.url, amount_total: s.r.amount_total } : `ERROR ${s.err}`;
    }
  }

  // 11. Server-side test payments
  const bare = await call('11', 'customers.create with NO name/address (control for export rules)', () => stripe.customers.create({ description: `Tab smoke bare customer ${TS}`, metadata: META }), (x) => `id=${x.id}`);
  const bareCus = bare.ok ? bare.r : null;
  const shipping = (cc, name) => ({ name, address: ADDR[cc] });
  const piBase = (cus, currency, amount, pm) => ({
    amount, currency, customer: cus.id, payment_method: pm, confirm: true,
    description: 'Tab smoke credit pack',
    automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
    metadata: META,
  });
  const piVariants = [
    ['usd pm_card_visa (as specified)', () => piBase(cusUS, 'usd', 500, 'pm_card_visa')],
    ['usd pm_card_us', () => piBase(cusUS, 'usd', 500, 'pm_card_us')],
    ['usd pm_card_visa + shipping', () => ({ ...piBase(cusUS, 'usd', 500, 'pm_card_visa'), shipping: shipping('US', 'Tab smoke Jenny Rosen') })],
    ['usd pm_card_visa + off_session:true', () => ({ ...piBase(cusUS, 'usd', 500, 'pm_card_visa'), off_session: true })],
    ['usd pm_card_visa payment_method_types:[card] (no automatic_payment_methods)', () => { const p = piBase(cusUS, 'usd', 500, 'pm_card_visa'); delete p.automatic_payment_methods; p.payment_method_types = ['card']; return p; }],
    ['usd pm_card_visa WITHOUT description (negative control)', () => { const p = piBase(cusUS, 'usd', 500, 'pm_card_visa'); delete p.description; return p; }],
    ['usd pm_card_visa WITHOUT customer (negative control)', () => { const p = piBase(cusUS, 'usd', 500, 'pm_card_visa'); delete p.customer; return p; }],
    ['usd pm_card_visa + error_on_requires_action:true (exact error text)', () => ({ ...piBase(cusUS, 'usd', 500, 'pm_card_visa'), error_on_requires_action: true })],
    ['usd pm_card_us + off_session:true', () => ({ ...piBase(cusUS, 'usd', 500, 'pm_card_us'), off_session: true })],
    ['usd pm_card_visa + off_session:true WITHOUT description (export-rule control)', () => { const p = { ...piBase(cusUS, 'usd', 500, 'pm_card_visa'), off_session: true }; delete p.description; return p; }],
    ['usd pm_card_visa + off_session:true WITHOUT customer (control)', () => { const p = { ...piBase(cusUS, 'usd', 500, 'pm_card_visa'), off_session: true }; delete p.customer; return p; }],
    bareCus && ['usd pm_card_visa + off_session:true, customer has NO name/address (export-rule control)', () => ({ ...piBase(bareCus, 'usd', 500, 'pm_card_visa'), off_session: true })],
    intl.gbp && ['gbp pm_card_gb', () => piBase(intl.gbp.cus, 'gbp', 400, 'pm_card_gb')],
    intl.gbp && ['gbp pm_card_gb + off_session:true', () => ({ ...piBase(intl.gbp.cus, 'gbp', 400, 'pm_card_gb'), off_session: true })],
    intl.sgd && ['sgd pm_card_sg', () => piBase(intl.sgd.cus, 'sgd', 650, 'pm_card_sg')],
    intl.sgd && ['sgd pm_card_sg + off_session:true', () => ({ ...piBase(intl.sgd.cus, 'sgd', 650, 'pm_card_sg'), off_session: true })],
  ].filter(Boolean);
  SUMMARY.pi = {};
  for (const [label, mk] of piVariants) {
    const r = await call('11', `paymentIntents.create ${label}`, () => stripe.paymentIntents.create(mk()),
      (pi) => `id=${pi.id} status=${pi.status} amount=${pi.amount} ${pi.currency} amount_received=${pi.amount_received} latest_charge=${idOf(pi.latest_charge)} next_action=${pi.next_action?.type ?? null} payment_method_types=${j(pi.payment_method_types)}`);
    SUMMARY.pi[label] = r.ok ? r.r.status : `ERROR ${r.err}`;
  }

  // 12. Billing alert
  const al = await call('12', 'billing.alerts.create usage_threshold gte=480 one_time filtered to customer', () => stripe.billing.alerts.create({
    title: `Tab smoke alert ${TS}`,
    alert_type: 'usage_threshold',
    usage_threshold: { gte: 480, meter: meter.id, recurrence: 'one_time', filters: [{ type: 'customer', customer: cusUS.id }] },
  }), (a) => j(a));
  SUMMARY.alert = al.ok ? al.r.status : `ERROR ${al.err}`;
  if (al.ok) lastHeaders = al.r.lastResponse?.headers ?? lastHeaders;

  // 13. API version + headers
  if (lastHeaders) {
    const names = Object.keys(lastHeaders).sort();
    const interesting = Object.fromEntries(names.filter((n) => /rate|limit|retry|stripe-version|request-id|stripe-should|priority|x-stripe/i.test(n)).map((n) => [n, lastHeaders[n]]));
    line('13', true, `SDK pinned api version=${Stripe.API_VERSION}; response header stripe-version=${lastHeaders['stripe-version']}`);
    note('13', `response header names: ${names.join(', ')}`);
    note('13', `rate-limit / routing related headers: ${j(interesting)}`);
    note('13', `rate-limit headers present on success responses: ${names.some((n) => /rate-?limit/i.test(n)) ? 'YES' : 'NO'}`);
  }
  try {
    const t = now();
    const res = await fetch(`https://api.stripe.com/v1/billing/meters/${meter.id}`, { headers: { Authorization: `Bearer ${KEY}` } });
    line('13', res.ok, `account DEFAULT api version (request sent without Stripe-Version header) = ${res.headers.get('stripe-version')} http=${res.status}`, now() - t);
    SUMMARY.accountDefaultApiVersion = res.headers.get('stripe-version');
  } catch (e) {
    line('13', false, `raw fetch failed: ${e.message}`);
  }

  // 12b. opportunistic, no waiting: did any "Tab smoke" alert (this run or an earlier run) fire? Read-only.
  await call('12', 'events.list({type:"billing.alert.triggered"}) filtered to Tab smoke alerts (no waiting)', () => stripe.events.list({ type: 'billing.alert.triggered', limit: 30 }),
    (l) => {
      const mine = l.data.filter((e) => String(e.data?.object?.alert?.title ?? '').startsWith('Tab smoke'));
      return `total_events_of_type=${l.data.length} tab_smoke_events=${mine.length} ` + j(mine.slice(0, 5).map((e) => ({
        event_created: e.created, alert: e.data.object.alert?.id, alert_title: e.data.object.alert?.title, customer: e.data.object.customer, value: e.data.object.value,
        this_run: e.data.object.alert?.id === al.r?.id,
      })));
    });

  // tidy: cancel smoke subscriptions created by THIS run that are still open (no invoice)
  if (!KEEP) {
    for (const s of createdSubs.filter((x) => !x.closed)) {
      await call('tidy', `subscriptions.cancel ${s.id} (own smoke object)`, () => stripe.subscriptions.cancel(s.id), (x) => `status=${x.status}`);
    }
  }

  out('SUMMARY ' + j(SUMMARY));
}

main().catch((e) => { out(`FATAL ${e?.message ?? e} ${e?.type ? errStr(e) : ''}`); process.exitCode = 1; });
