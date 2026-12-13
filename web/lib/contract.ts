// Shapes from docs/FRONTEND.md that are not in the shared types file.
import type { AccountState, BuyerProfile, Money, ProfileId } from "./types";

export interface JobRound {
  key: string;
  label: string;
  units: number;
}

export interface TabConfig {
  seller: { name: string; city: string; country: string; service: string };
  profiles: BuyerProfile[];
  job: { id: string; title: string; unit_label: string; rounds: JobRound[] };
  defaults: { profile: ProfileId; limit_units: number; rounds: string[]; pack_units: number };
  vocabulary: Record<string, string>;
}

export interface Health {
  ok: boolean;
  mode: string;
  store: string;
  worker: { mode: string; model?: string };
  seller_country: string;
  webhook_configured: boolean;
}

export interface NaiveRun {
  mode: "naive";
  limit: Money;
  spent: Money;
  over_limit: Money;
  rounds: { key: string; label: string; started: boolean; units: number }[];
  timeline: { t_ms: number; event: string; round?: string; room_seen?: number; [k: string]: unknown }[];
}

export interface TopupResult {
  /** Present against the live API: send the browser here. */
  checkout_url?: string;
  checkout_session?: string;
  /** Present in preview: there is no Checkout, the pack is credited directly. */
  state?: AccountState;
}

export type ApproveBody = { option: "exact" | "buffer"; version: number } | { limit_units: number; version: number };

export class ApiFailure extends Error {
  code: string;
  status: number;
  details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface TabApi {
  mode: "live" | "preview";
  baseUrl?: string;
  health(): Promise<Health>;
  config(): Promise<TabConfig>;
  createAccount(profile: ProfileId): Promise<AccountState>;
  getAccount(account: string): Promise<AccountState>;
  getByTab(tab: string): Promise<AccountState>;
  topup(account: string, returnUrl: string): Promise<TopupResult>;
  openTab(account: string, limitUnits: number, label?: string): Promise<AccountState>;
  run(tab: string, rounds: string[]): Promise<AccountState>;
  approve(tab: string, body: ApproveBody): Promise<AccountState>;
  close(tab: string): Promise<AccountState>;
  naive(account: string, limitUnits: number, rounds: string[]): Promise<NaiveRun>;
}
