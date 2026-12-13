// Everything Tab asks of Stripe, in one place.
//
//   Pack    -> Checkout (payment, buyer's currency) -> Billing Credit Grant
//   Tab     -> Subscription on a metered Price backed by a Billing Meter
//   Round   -> one Meter Event when the round commits
//   Check   -> final Invoice of that subscription, paid by the credit grant
//
// Stripe stays the system of record for money. Tab adds the one thing Stripe
// Billing does not have: a decision before the work starts.

import Stripe from "stripe";
import { ADDRESSES, DEFAULTS, JOB, PROFILES, SELLER, env, packAmountMinor } from "./config.js";
import type { BuyerProfile, ProfileId } from "./types.js";

const VERSION = process.env.TAB_CATALOG_VERSION ?? "v1";
const METER_EVENT = `tab_listings_${VERSION}`;
const meteredKey = (currency: string) => `tab_listing_${currency}_${VERSION}`;
const packKey = (currency: string) => `tab_pack_${currency}_${VERSION}`;

let client: Stripe | null = null;

export function stripe(): Stripe {
  if (!client) {
    const key = env.stripeKey();
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
    if (!/^(sk|rk)_test_/.test(key)) throw new Error("Tab only runs against a Stripe sandbox (test key).");
    client = new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "Tab", version: "0.1.0" } });
  }
  return client;
}

// ---------------------------------------------------------------------------
// Catalog: one meter, one metered price and one pack price per currency
// ---------------------------------------------------------------------------

export interface Catalog {
  meter: string;
  meter_event: string;
  metered: Record<string, string>;
  packs: Record<string, string>;
}

let catalog: Promise<Catalog> | null = null;

export function getCatalog(): Promise<Catalog> {
  if (!catalog) {
    catalog = loadCatalog().catch((e) => {
      catalog = null;
      throw e;
    });
  }
  return catalog;
}

async function ensureProduct(id: string, name: string, description: string): Promise<string> {
  const s = stripe();
  try {
    return (await s.products.retrieve(id)).id;
  } catch {
    try {
      return (await s.products.create({ id, name, description, metadata: { app: "tab" } })).id;
    } catch {
      return (await s.products.retrieve(id)).id; // created by a parallel start
    }
  }
}

async function loadCatalog(): Promise<Catalog> {
  const preset = process.env.TAB_CATALOG;
  if (preset) {
    try {
      const c = JSON.parse(preset) as Catalog;
      if (c.meter && c.metered && c.packs) return c;
    } catch {
      /* fall through to discovery */
    }
  }
  const s = stripe();
  const profiles = Object.values(PROFILES);
  const found = await s.prices.list({
    lookup_keys: profiles.flatMap((p) => [meteredKey(p.currency), packKey(p.currency)]),
    active: true,
    limit: 20,
  });
  const byKey = new Map(found.data.map((p) => [p.lookup_key ?? "", p]));

  let meter = "";
  for (const p of profiles) {
    const m = byKey.get(meteredKey(p.currency))?.recurring?.meter;
    if (m) meter = m;
  }
  if (!meter) {
    const meters = await s.billing.meters.list({ status: "active", limit: 100 });
    meter =
      meters.data.find((m) => m.event_name === METER_EVENT)?.id ??
      (
        await s.billing.meters.create({
          display_name: `Tab · ${SELLER.name} listings localized`,
          event_name: METER_EVENT,
          default_aggregation: { formula: "sum" },
          customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
          value_settings: { event_payload_key: "value" },
        })
      ).id;
  }

  const metered: Record<string, string> = {};
  const packs: Record<string, string> = {};
  let unitProduct = "";
  let packProduct = "";
  for (const p of profiles) {
    const m = byKey.get(meteredKey(p.currency));
    if (m) {
      metered[p.currency] = m.id;
    } else {
      unitProduct ||= await ensureProduct(
        `tab_listing_${VERSION}`,
        `Tab · ${SELLER.name} listing localization`,
        "One product listing localized into one language. Metered per listing.",
      );
      metered[p.currency] = (
        await s.prices.create({
          product: unitProduct,
          currency: p.currency,
          unit_amount_decimal: Stripe.Decimal.from(p.unit_price_minor),
          billing_scheme: "per_unit",
          recurring: { interval: "month", usage_type: "metered", meter },
          lookup_key: meteredKey(p.currency),
          transfer_lookup_key: true,
          nickname: `Tab listing · ${p.currency.toUpperCase()}`,
          metadata: { app: "tab" },
        })
      ).id;
    }
    const k = byKey.get(packKey(p.currency));
    if (k) {
      packs[p.currency] = k.id;
    } else {
      packProduct ||= await ensureProduct(
        `tab_pack_${VERSION}`,
        `Tab · ${SELLER.name} prepaid pack (${DEFAULTS.pack_units.toLocaleString("en-US")} listings)`,
        "Prepaid credit for listing localization. Spent only through tabs the buyer opens.",
      );
      packs[p.currency] = (
        await s.prices.create({
          product: packProduct,
          currency: p.currency,
          unit_amount: packAmountMinor(p),
          lookup_key: packKey(p.currency),
          transfer_lookup_key: true,
          nickname: `Tab pack · ${p.currency.toUpperCase()}`,
          metadata: { app: "tab", units: String(DEFAULTS.pack_units) },
        })
      ).id;
    }
  }
  return { meter, meter_event: METER_EVENT, metered, packs };
}

let accountId: Promise<string> | null = null;

/** The Stripe account id, used only for Dashboard links. */
export function getAccountId(): Promise<string> {
  const preset = env.stripeAccount();
  if (preset) return Promise.resolve(preset);
  if (!accountId) {
    accountId = (stripe().accounts.retrieveCurrent() as Promise<{ id: string }>).then((a) => a.id).catch(() => "");
  }
  return accountId;
}

// ---------------------------------------------------------------------------
// Buyers
// ---------------------------------------------------------------------------

export async function createBuyer(profileId: ProfileId): Promise<Stripe.Customer> {
  const p = PROFILES[profileId];
  const address = ADDRESSES[profileId];
  return stripe().customers.create({
    name: p.buyer_name,
    email: `accounts@${p.buyer_name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.example`,
    address,
    shipping: { name: p.buyer_name, address },
    preferred_locales: [p.locale],
    description: `Tab demo buyer · ${p.city}, ${p.country_name}`,
    metadata: { app: "tab", profile: profileId },
  });
}

export async function getBuyerProfile(customer: string): Promise<ProfileId | null> {
  try {
    const c = await stripe().customers.retrieve(customer);
    if ((c as { deleted?: boolean }).deleted) return null;
    const meta = (c as Stripe.Customer).metadata ?? {};
    if (meta.app !== "tab") return null;
    const p = meta.profile;
    return p === "us" || p === "gb" || p === "sg" ? p : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Packs: Checkout in the buyer's currency, then a credit grant
// ---------------------------------------------------------------------------

export async function createTopupSession(args: {
  customer: string;
  profile: BuyerProfile;
  packs: number;
  apiBase: string;
  returnUrl: string;
}): Promise<Stripe.Checkout.Session> {
  const cat = await getCatalog();
  const units = DEFAULTS.pack_units * args.packs;
  const what = `${SELLER.name} prepaid pack: ${units.toLocaleString("en-US")} ${JOB.unit_label}s localized (export of software services)`;
  return stripe().checkout.sessions.create({
    mode: "payment",
    customer: args.customer,
    line_items: [{ price: cat.packs[args.profile.currency], quantity: args.packs }],
    // An Indian business exporting services needs the buyer's name, address and a description on the charge.
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    payment_intent_data: { description: what, metadata: { app: "tab", kind: "pack", account: args.customer } },
    invoice_creation: { enabled: true, invoice_data: { description: what, metadata: { app: "tab", kind: "pack" } } },
    metadata: {
      app: "tab",
      kind: "pack",
      account: args.customer,
      units: String(units),
      return_url: args.returnUrl.slice(0, 480),
    },
    success_url: `${args.apiBase}/api/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${args.apiBase}/api/checkout/cancel?account=${encodeURIComponent(args.customer)}&to=${encodeURIComponent(args.returnUrl)}`,
  });
}

export function retrieveSession(id: string): Promise<Stripe.Checkout.Session> {
  return stripe().checkout.sessions.retrieve(id);
}

/** Turns a paid pack into Stripe billing credits. The idempotency key makes a second call return the same grant. */
export async function grantCredits(args: {
  customer: string;
  profile: BuyerProfile;
  units: number;
  ref: string;
}): Promise<{ id: string }> {
  const value = Math.round(args.units * Number(args.profile.unit_price_minor));
  const grant = await stripe().billing.creditGrants.create(
    {
      customer: args.customer,
      name: `Tab pack · ${args.units.toLocaleString("en-US")} listings`,
      category: "paid",
      amount: { type: "monetary", monetary: { currency: args.profile.currency, value } },
      applicability_config: { scope: { price_type: "metered" } },
      metadata: { app: "tab", ref: args.ref, units: String(args.units) },
    },
    { idempotencyKey: `tab-grant-${args.ref}` },
  );
  return { id: grant.id };
}

/**
 * A sandbox-only card payment made on the server, for automated tests. An Indian account
 * asks for 3D Secure on cards, which only a browser can complete, so this can come back
 * unpaid; the real flow goes through Checkout, which handles it.
 */
export async function testPayment(args: {
  customer: string;
  profile: BuyerProfile;
  units: number;
}): Promise<{ id: string; status: string }> {
  const amount = Math.round(args.units * Number(args.profile.unit_price_minor));
  try {
    const pi = await stripe().paymentIntents.create({
      amount,
      currency: args.profile.currency,
      customer: args.customer,
      payment_method: "pm_card_visa",
      confirm: true,
      off_session: true,
      automatic_payment_methods: { enabled: true, allow_redirects: "never" },
      description: `${SELLER.name} prepaid pack: ${args.units} listings (export of software services, test)`,
      metadata: { app: "tab", kind: "pack-test" },
    });
    return { id: pi.id, status: pi.status };
  } catch (e) {
    const pi = (e as { payment_intent?: { id?: string; status?: string } }).payment_intent;
    return { id: pi?.id ?? `test_${Date.now().toString(36)}`, status: pi?.status ?? "failed" };
  }
}

// ---------------------------------------------------------------------------
// Tabs: a subscription per tab, usage on the meter, the check as an invoice
// ---------------------------------------------------------------------------

export async function openSubscription(args: {
  customer: string;
  profile: BuyerProfile;
  tabId: string;
  limitUnits: number;
}): Promise<{ id: string }> {
  const cat = await getCatalog();
  const sub = await stripe().subscriptions.create(
    {
      customer: args.customer,
      items: [{ price: cat.metered[args.profile.currency] }],
      description: `Tab ${args.tabId} · limit ${args.limitUnits} listings`,
      metadata: { app: "tab", tab: args.tabId, limit_units: String(args.limitUnits) },
    },
    { idempotencyKey: `tab-sub-${args.tabId}` },
  );
  return { id: sub.id };
}

/** Records committed usage on Stripe's meter. The identifier makes a retry count once. */
export async function recordUsage(args: { customer: string; units: number; identifier: string }): Promise<void> {
  const cat = await getCatalog();
  await stripe().billing.meterEvents.create({
    event_name: cat.meter_event,
    payload: { stripe_customer_id: args.customer, value: String(args.units) },
    identifier: args.identifier,
  });
}

/** How many units Stripe has aggregated for this tab so far, read from the upcoming invoice. */
export async function usageSeen(args: { customer: string; subscription: string }): Promise<number> {
  const preview = (await stripe().invoices.createPreview({
    customer: args.customer,
    subscription: args.subscription,
  })) as unknown as { lines: { data: { quantity?: number | null }[] } };
  return preview.lines.data.reduce((n, l) => n + (l.quantity ?? 0), 0);
}

export interface SettledInvoice {
  id: string;
  status: string;
  total_minor: number;
  amount_due_minor: number;
  credits_applied_minor: number;
  hosted_url?: string;
  pdf_url?: string;
}

function summarize(inv: Stripe.Invoice): SettledInvoice {
  const credits = (
    (inv as unknown as { total_pretax_credit_amounts?: { amount: number }[] | null }).total_pretax_credit_amounts ?? []
  ).reduce((n, c) => n + c.amount, 0);
  return {
    id: inv.id ?? "",
    status: inv.status ?? "unknown",
    total_minor: inv.total,
    amount_due_minor: inv.amount_due,
    credits_applied_minor: credits,
    hosted_url: inv.hosted_invoice_url ?? undefined,
    pdf_url: inv.invoice_pdf ?? undefined,
  };
}

/**
 * Closes the tab on Stripe: ends the subscription, bills its usage now and
 * finalizes the invoice so the buyer's credits are applied to it.
 */
export async function settleSubscription(subscription: string): Promise<SettledInvoice | null> {
  const s = stripe();
  let latest: string | Stripe.Invoice | null = null;
  try {
    const sub = await s.subscriptions.cancel(subscription, { invoice_now: true });
    latest = sub.latest_invoice;
  } catch (e) {
    // Already ended by an earlier attempt: carry on and find its invoice.
    const sub = await s.subscriptions.retrieve(subscription);
    if (sub.status !== "canceled") throw e;
    latest = sub.latest_invoice;
  }
  const id = typeof latest === "string" ? latest : latest?.id;
  if (!id) return null;
  let inv = await s.invoices.retrieve(id);
  if (inv.status === "draft") inv = await s.invoices.finalizeInvoice(id);
  if (inv.status === "open" && inv.amount_due === 0) inv = await s.invoices.retrieve(id);
  return summarize(inv);
}

/** Ends a tab's subscription without billing: nothing was used. */
export async function cancelSubscription(subscription: string): Promise<void> {
  try {
    await stripe().subscriptions.cancel(subscription);
  } catch {
    /* already ended */
  }
}

// ---------------------------------------------------------------------------
// A live read of what Stripe holds for one buyer
// ---------------------------------------------------------------------------

export async function creditBalanceMinor(customer: string): Promise<number | null> {
  try {
    const sum = (await stripe().billing.creditBalanceSummaries.retrieve({
      customer,
      filter: { type: "applicability_scope", applicability_scope: { price_type: "metered" } },
    })) as unknown as { balances?: { available_balance?: { monetary?: { value?: number } } }[] };
    return (sum.balances ?? []).reduce((n, b) => n + (b.available_balance?.monetary?.value ?? 0), 0);
  } catch {
    return null;
  }
}

export async function trace(customer: string) {
  const s = stripe();
  const [grants, subs, invoices, balance] = await Promise.all([
    s.billing.creditGrants.list({ customer, limit: 20 }),
    s.subscriptions.list({ customer, status: "all", limit: 20 }),
    s.invoices.list({ customer, limit: 20 }),
    creditBalanceMinor(customer),
  ]);
  return {
    credit_balance_minor: balance,
    credit_grants: grants.data.map((g) => ({
      id: g.id,
      name: g.name,
      amount_minor: g.amount.monetary?.value ?? 0,
      currency: g.amount.monetary?.currency,
      category: g.category,
      created: new Date(g.created * 1000).toISOString(),
    })),
    subscriptions: subs.data.map((x) => ({
      id: x.id,
      status: x.status,
      tab: x.metadata?.tab,
      created: new Date(x.created * 1000).toISOString(),
    })),
    invoices: invoices.data.map((i) => ({ ...summarize(i), created: new Date(i.created * 1000).toISOString() })),
  };
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

export function verifyWebhook(rawBody: string, signature: string): Promise<Stripe.Event> {
  const secret = env.webhookSecret();
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not set.");
  return stripe().webhooks.constructEventAsync(rawBody, signature, secret);
}
