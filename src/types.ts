// Shared types for the Tab API. The frontend can import or copy this file as is:
// it has no runtime code and no dependencies.

/** An amount of work and what it costs in the buyer's own currency. */
export interface Money {
  /** Whole units of work. One unit is one "pour": the smallest thing Tab meters. */
  units: number;
  /** The same amount in the currency's minor unit (cents, pence). Can be fractional: 1 unit = 0.5 cents. */
  minor: number;
  /** Lowercase ISO currency code, e.g. "usd". */
  currency: string;
  /** Ready-to-show string in the buyer's locale, e.g. "$2.00" or "$0.005". */
  formatted: string;
}

export type ProfileId = "us" | "gb" | "sg";

/** A buyer abroad: where they are, what currency they pay in, and the local price points. */
export interface BuyerProfile {
  id: ProfileId;
  country: string;
  country_name: string;
  city: string;
  currency: string;
  locale: string;
  /** Fictional buyer used for the demo. */
  buyer_name: string;
  /** Price of one unit in the currency's minor unit, as a decimal string, e.g. "0.5" (half a cent). */
  unit_price_minor: string;
  unit_price: Money;
  /** The prepaid pack sold through Stripe Checkout. */
  pack: Money;
  /** Stripe's published test card for this country. Safe to show: it only works in test mode. */
  test_card: string;
}

export type TabState =
  /** Running: rounds can be ordered against the limit. */
  | "open"
  /** A round was refused because it would exceed the limit. Waiting for the buyer. */
  | "cut_off"
  /** Buyer closed out. Usage is being settled on Stripe. */
  | "closing"
  /** Settled. The check is final. */
  | "closed"
  /** Closed before any work was done. The whole hold was released. */
  | "void";

export type RoundState =
  /** Authorized and working. Its maximum is reserved inside the tab. */
  | "running"
  /** Finished. Actual usage is committed and recorded on Stripe. */
  | "done"
  /** Refused before it started: it did not fit under the limit. No work was done, nothing was spent. */
  | "cut_off"
  /** Approved after a cut-off and waiting to be picked up again. */
  | "queued";

/** One batch of work ordered on a tab, e.g. "localize 400 listings into Spanish". */
export interface Round {
  /** Chosen by the caller, unique within the tab, e.g. "es". Reusing a key never repeats finished work. */
  key: string;
  label: string;
  state: RoundState;
  /** The most this round can cost. Reserved in full before any work starts. */
  max: Money;
  /** Units finished so far. */
  done: Money;
  /** How many times this round was started. Stays at 0 while cut off. */
  starts: number;
  started_at?: string;
  completed_at?: string;
  /** A few recent outputs from the work itself, newest last. */
  sample: { sku: string; source: string; output: string }[];
  /** True when the work was produced by the built-in simulated workload instead of a live model. */
  simulated: boolean;
  /** Stripe meter event that recorded this round's usage, once it is done. */
  stripe_meter_event?: { identifier: string; sent_at: string };
}

/** The buyer's decision to raise a tab's limit ("another round"). */
export interface Approval {
  at: string;
  from: Money;
  to: Money;
  /** No card payment happens on approval: it only releases money the buyer already prepaid. */
  payment_required: false;
}

/** The receipt for a closed tab, backed by a Stripe invoice. */
export interface Check {
  status: "settling" | "settled" | "failed";
  /** What the work cost. */
  used: Money;
  /** How much of the limit was never used and went back to the buyer's balance. */
  released: Money;
  /** Covered by prepaid credits. */
  credits_applied?: Money;
  /** What is left to pay by card. Zero whenever credits cover the usage. */
  amount_due?: Money;
  /** Units Stripe has aggregated so far while settling. */
  stripe_units_seen?: number;
  stripe_invoice?: {
    id: string;
    status: string;
    hosted_url?: string;
    pdf_url?: string;
    dashboard_url: string;
  };
  settled_at?: string;
  error?: string;
}

/** A spending limit for one job. */
export interface Tab {
  id: string;
  label: string;
  state: TabState;
  /** Bumps on every change to the limit. Send it back with an approval so a stale screen cannot approve twice. */
  version: number;
  /** The most this job may spend. Set by the buyer, never by the worker. */
  limit: Money;
  /** Committed usage: work that is finished. */
  spent: Money;
  /** Reserved by running rounds for work not finished yet. */
  reserved: Money;
  /** limit - spent - reserved: what a new round can still be authorized against. */
  room: Money;
  /** True once spending passes 80% of the limit ("last call"). */
  last_call: boolean;
  rounds: Round[];
  approvals: Approval[];
  /** Present while a round is cut off: exactly what the buyer needs to decide. */
  cut_off?: {
    round_key: string;
    round_label: string;
    needed: Money;
    room: Money;
    /** The smallest new limit that lets the refused round run. */
    min_limit: Money;
    /** Paid credit outside this tab that an approval can draw on without a new payment. */
    available_outside_tab: Money;
    /** Units the buyer would have to buy first. Zero when an approval alone is enough. */
    payment_needed: Money;
    /** Ready-made choices: the exact amount, and the exact amount plus a buffer. */
    options: { id: "exact" | "buffer"; limit: Money; label: string }[];
  };
  check?: Check;
  opened_at: string;
  closed_at?: string;
  stripe: { subscription?: string; subscription_url?: string };
}

/** A prepaid pack the buyer bought through Stripe Checkout. */
export interface Funding {
  checkout_session: string;
  credit_grant: string;
  amount: Money;
  at: string;
  /** "webhook" when Stripe's webhook delivered it, "return" when the buyer's redirect got there first. */
  via: "webhook" | "return" | "test";
}

/** One line of the activity feed. */
export interface FeedEvent {
  id: string;
  at: string;
  /** Dotted event name, e.g. "tab.opened", "round.cut_off", "stripe.webhook". See docs/FRONTEND.md. */
  type: string;
  /** Who produced it: Tab's own ledger, a Stripe API call we made, or a webhook Stripe sent us. */
  source: "tab" | "stripe" | "webhook";
  message: string;
  data?: Record<string, unknown>;
}

/** Everything a screen needs, in one object. Returned by GET /api/accounts/:id. */
export interface AccountState {
  account: {
    id: string;
    profile: BuyerProfile;
    created_at: string;
  };
  /** The buyer's prepaid balance and what it is committed to. */
  balance: {
    /** Everything the buyer has paid for. */
    funded: Money;
    /** Finished work across all tabs. */
    spent: Money;
    /** Held by open tabs: permission given but not used yet. */
    held: Money;
    /** funded - spent - held: what a new tab or an approval can draw on. */
    available: Money;
    /** Successful card payments so far. Approvals never add to it. */
    payments: number;
  };
  funding: Funding[];
  /** The tab that is currently open, cut off or closing. Null when there is none. */
  tab: Tab | null;
  /** Finished tabs, newest first. */
  history: Tab[];
  feed: FeedEvent[];
  stripe: {
    customer: string;
    customer_url: string;
    meter?: string;
    meter_url?: string;
  };
  /** How soon to ask again, in milliseconds: short while work is running, long when idle. */
  poll_ms: number;
  server_time: string;
}

/** Body of every error response. */
export interface ApiError {
  error: {
    /** Stable machine-readable code, e.g. "insufficient_funds". */
    code: string;
    message: string;
    [extra: string]: unknown;
  };
}
