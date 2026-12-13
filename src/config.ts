import type { BuyerProfile, Money, ProfileId } from "./types.js";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

export const env = {
  stripeKey: () => process.env.STRIPE_SECRET_KEY ?? "",
  webhookSecret: () => process.env.STRIPE_WEBHOOK_SECRET ?? "",
  upstashUrl: () => process.env.UPSTASH_REDIS_REST_URL ?? "",
  upstashToken: () => process.env.UPSTASH_REDIS_REST_TOKEN ?? "",
  /** Public URL of this API, used for Stripe redirects. Falls back to the request's own origin. */
  publicUrl: () => (process.env.PUBLIC_URL ?? "").replace(/\/+$/, ""),
  /** Stripe account id, used only to build Dashboard links. Discovered at runtime when unset. */
  stripeAccount: () => process.env.STRIPE_ACCOUNT_ID ?? "",
};

// ---------------------------------------------------------------------------
// The seller (us) and the job we sell
// ---------------------------------------------------------------------------

export const SELLER = {
  name: process.env.SELLER_NAME ?? "Lipi",
  city: "Bengaluru",
  country: "IN",
  service: "AI localization of product listings, sold by the listing",
};

export const JOB = {
  id: "catalog-localization",
  title: "Localize a 400-listing product catalog",
  unit_label: "listing",
  /** Units in one round: one language over the whole catalog. */
  round_units: 400,
  rounds: [
    { key: "es", label: "Spanish" },
    { key: "fr", label: "French" },
    { key: "de", label: "German" },
    { key: "ja", label: "Japanese" },
    { key: "pt", label: "Portuguese" },
    { key: "it", label: "Italian" },
  ],
};

export const DEFAULTS = {
  profile: "us" as ProfileId,
  pack_units: 1000,
  limit_units: 600,
  rounds: ["es", "fr"],
  /** Share of the limit at which a tab hits "last call". */
  last_call_ratio: 0.8,
  /** Extra units offered on top of the exact amount in the "buffer" approval option. */
  buffer_units: 100,
};

/** How fast the demo worker pours. Pacing only: the metering is the same at any speed. */
export const PACES = {
  fast: { pour_units: 20, pour_ms: 60 },
  normal: { pour_units: 8, pour_ms: 110 },
  slow: { pour_units: 4, pour_ms: 160 },
} as const;
export type Pace = keyof typeof PACES;

// ---------------------------------------------------------------------------
// Buyers abroad: local currency and local price points
// ---------------------------------------------------------------------------

interface ProfileSeed {
  id: ProfileId;
  country: string;
  country_name: string;
  city: string;
  currency: string;
  locale: string;
  buyer_name: string;
  /** Price of one unit in the currency's minor unit, as a decimal string. */
  unit_price_minor: string;
  test_card: string;
  address: { line1: string; city: string; state?: string; postal_code: string; country: string };
}

const SEEDS: ProfileSeed[] = [
  {
    id: "us",
    country: "US",
    country_name: "United States",
    city: "Austin",
    currency: "usd",
    locale: "en-US",
    buyer_name: "Juniper & Vine Skincare",
    unit_price_minor: "0.5",
    test_card: "4242 4242 4242 4242",
    address: { line1: "500 W 2nd St", city: "Austin", state: "TX", postal_code: "78701", country: "US" },
  },
  {
    id: "gb",
    country: "GB",
    country_name: "United Kingdom",
    city: "London",
    currency: "gbp",
    locale: "en-GB",
    buyer_name: "Hollis & Reed Outfitters",
    unit_price_minor: "0.4",
    test_card: "4000 0082 6000 0000",
    address: { line1: "12 Clerkenwell Road", city: "London", postal_code: "EC1M 5PQ", country: "GB" },
  },
  {
    id: "sg",
    country: "SG",
    country_name: "Singapore",
    city: "Singapore",
    currency: "sgd",
    locale: "en-SG",
    buyer_name: "Tembusu Home",
    unit_price_minor: "0.65",
    test_card: "4000 0070 2000 0003",
    address: { line1: "1 Raffles Place", city: "Singapore", postal_code: "048616", country: "SG" },
  },
];

/** Converts a unit count into money for a currency and per-unit price. */
export function money(units: number, seed: { currency: string; locale: string; unit_price_minor: string }): Money {
  const minor = Math.round(units * Number(seed.unit_price_minor) * 1e6) / 1e6;
  const major = minor / 100;
  // Show sub-cent amounts with the precision they need, whole cents as usual.
  const wholeCents = Math.abs(minor - Math.round(minor)) < 1e-9;
  const formatted = new Intl.NumberFormat(seed.locale, {
    style: "currency",
    currency: seed.currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: wholeCents ? 2 : 4,
  })
    .format(major)
    // A Singapore buyer sees "$" for their own dollar; spell it out so it is never read as US dollars.
    .replace(/^\$/, seed.currency === "sgd" ? "S$" : "$");
  return { units, minor, currency: seed.currency, formatted };
}

function toProfile(seed: ProfileSeed): BuyerProfile {
  return {
    id: seed.id,
    country: seed.country,
    country_name: seed.country_name,
    city: seed.city,
    currency: seed.currency,
    locale: seed.locale,
    buyer_name: seed.buyer_name,
    unit_price_minor: seed.unit_price_minor,
    unit_price: money(1, seed),
    pack: money(DEFAULTS.pack_units, seed),
    test_card: seed.test_card,
  };
}

export const PROFILES: Record<ProfileId, BuyerProfile> = Object.fromEntries(
  SEEDS.map((s) => [s.id, toProfile(s)]),
) as Record<ProfileId, BuyerProfile>;

export const ADDRESSES: Record<ProfileId, ProfileSeed["address"]> = Object.fromEntries(
  SEEDS.map((s) => [s.id, s.address]),
) as Record<ProfileId, ProfileSeed["address"]>;

export function isProfileId(v: unknown): v is ProfileId {
  return v === "us" || v === "gb" || v === "sg";
}

/** Pack price in the currency's minor unit (whole number), for Stripe. */
export function packAmountMinor(profile: BuyerProfile, packs = 1): number {
  return Math.round(DEFAULTS.pack_units * Number(profile.unit_price_minor) * packs);
}

export const VOCABULARY = {
  pack: "Prepaid credit the buyer buys once, in their own currency.",
  tab: "A spending limit for one job. Money paid is not permission to spend it.",
  limit: "The most a tab may spend. Set by the buyer, never by the worker.",
  round: "One batch of work ordered on a tab. Its full cost is reserved before it starts.",
  pour: "One unit of work, the smallest thing metered.",
  last_call: "The tab has passed 80% of its limit.",
  cut_off: "A round was refused before it started because it would not fit under the limit.",
  another_round: "The buyer raises the limit. No card payment is involved.",
  close_out: "The buyer ends the tab. Usage settles on Stripe and the unused limit is released.",
  the_check: "The receipt for a closed tab, backed by a Stripe invoice with credits applied.",
};
