// Registers Tab's webhook endpoint on the Stripe sandbox and saves its signing secret to .env.
//   npx tsx scripts/webhook.ts https://your-api.example
// The secret is written to .env and never printed.
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import Stripe from "stripe";

const base = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!/^https:\/\//.test(base)) {
  console.error("Usage: npx tsx scripts/webhook.ts https://your-api.example");
  process.exit(1);
}
const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!/^(sk|rk)_test_/.test(key)) {
  console.error("STRIPE_SECRET_KEY must be a sandbox key.");
  process.exit(1);
}
const stripe = new Stripe(key);
const url = `${base}/api/webhooks/stripe`;

// The signing secret is only shown when an endpoint is created, so an older endpoint of ours for the same URL is replaced.
// An optional second argument names an older host of ours whose endpoint should go too.
const retired = process.argv[3] ? `${process.argv[3].replace(/\/+$/, "")}/api/webhooks/stripe` : "";
const existing = await stripe.webhookEndpoints.list({ limit: 100 });
for (const ep of existing.data) {
  if ((ep.url === url || ep.url === retired) && ep.metadata?.app === "tab") {
    await stripe.webhookEndpoints.del(ep.id);
    console.log(`Replaced our earlier endpoint ${ep.id}.`);
  }
}

const ep = await stripe.webhookEndpoints.create({
  url,
  description: "Tab: funds prepaid packs and mirrors billing events into the buyer's feed",
  enabled_events: [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "invoice.finalized",
    "invoice.paid",
    "customer.subscription.created",
    "customer.subscription.deleted",
    "billing.alert.triggered",
  ],
  metadata: { app: "tab" },
});

const secret = ep.secret ?? "";
if (!secret) {
  console.error("Stripe did not return a signing secret.");
  process.exit(1);
}
const envPath = new URL("../.env", import.meta.url);
const lines = readFileSync(envPath, "utf8")
  .split(/\r?\n/)
  .filter((l) => l.trim() !== "" && !/^\s*STRIPE_WEBHOOK_SECRET\s*=/.test(l));
lines.push(`STRIPE_WEBHOOK_SECRET=${secret}`);
writeFileSync(envPath, lines.join("\n") + "\n");
console.log(`Webhook endpoint ${ep.id} -> ${url}`);
console.log(`Events: ${ep.enabled_events.join(", ")}`);
console.log("Signing secret saved to .env as STRIPE_WEBHOOK_SECRET (not shown).");
