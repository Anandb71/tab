// Tab sandbox probe: void OPEN smoke invoices and check whether the billing credits they consumed come back.
// Also tidies the sandbox: the smoke run leaves a few open "overage" invoices behind.
// Run: node scripts/probe-void.mjs in_123 in_456 ...
// Refuses any invoice whose customer is not a smoke customer (metadata.kind === "smoke") or that is not open.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Stripe from 'stripe';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const KEY = process.env.STRIPE_SECRET_KEY;
if (!KEY || !/^(sk|rk)_test_/.test(KEY)) { console.error('STRIPE_SECRET_KEY missing or not a test-mode key'); process.exit(1); }
const stripe = new Stripe(KEY, { maxNetworkRetries: 1, timeout: 30000 });

const ids = process.argv.slice(2).filter((a) => a.startsWith('in_'));
if (!ids.length) { console.error('usage: node scripts/probe-void.mjs in_... [in_...]'); process.exit(1); }
const j = (o) => JSON.stringify(o);
const out = (s) => console.log(String(s).split(KEY).join('[REDACTED_KEY]'));
const FILTER = { type: 'applicability_scope', applicability_scope: { price_type: 'metered' } };
const bal = async (cus) => {
  const s = await stripe.billing.creditBalanceSummaries.retrieve({ customer: cus, filter: FILTER });
  return s.balances?.[0]?.available_balance?.monetary ?? null;
};

for (const id of ids) {
  try {
    const inv = await stripe.invoices.retrieve(id, { expand: ['customer'] });
    const cus = inv.customer;
    if (cus?.metadata?.kind !== 'smoke' || cus?.metadata?.app !== 'tab') { out(`SKIP ${id}: customer is not a Tab smoke customer`); continue; }
    if (inv.status !== 'open') { out(`SKIP ${id}: status is ${inv.status}, not open`); continue; }
    const applied = (inv.total_pretax_credit_amounts ?? []).reduce((a, c) => a + (c.amount ?? 0), 0);
    const before = await bal(cus.id);
    const t = performance.now();
    const v = await stripe.invoices.voidInvoice(id);
    const ms = Math.round(performance.now() - t);
    const after = await bal(cus.id);
    const tx = await stripe.billing.creditBalanceTransactions.list({ customer: cus.id, limit: 10 });
    out(`PASS void ${id} (${inv.currency}) status ${inv.status} -> ${v.status} in ${ms}ms; amount_due ${inv.amount_due} -> ${v.amount_due}; credits that had been applied=${applied}; credit balance before=${j(before)} after=${j(after)} -> ${after && before && after.value === before.value + applied ? 'credits REINSTATED' : 'credits NOT reinstated (yet)'}`);
    out(`     credit balance transactions now: ${j(tx.data.map((x) => ({ type: x.type, credit: x.credit?.amount?.monetary?.value, credit_type: x.credit?.type, debit: x.debit?.amount?.monetary?.value, invoice: x.debit?.credits_applied?.invoice ?? x.credit?.credits_application_invoice_voided?.invoice })))}`);
  } catch (e) {
    out(`FAIL ${id}: ${e.message}`);
  }
}
