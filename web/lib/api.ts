import { ApiFailure, type ApproveBody, type Health, type NaiveRun, type TabApi, type TabConfig, type TopupResult } from "./contract";
import { previewApi } from "./preview";
import type { AccountState } from "./types";

const ENV_URL = (process.env.NEXT_PUBLIC_SOLISTAIR_API_URL ?? "").replace(/\/+$/, "");
const FORCE_PREVIEW_KEY = "solistair.force-preview";

async function call<T>(base: string, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiFailure(0, "unreachable", `Can't reach the SOLISTAIR API at ${base}.`);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } } | null)?.error;
    const { code, message, ...details } = (err ?? {}) as Record<string, unknown>;
    throw new ApiFailure(res.status, typeof code === "string" ? code : "http_error", typeof message === "string" ? message : `The SOLISTAIR API answered ${res.status}.`, details);
  }
  return json as T;
}

function liveApi(base: string): TabApi {
  const enc = encodeURIComponent;
  return {
    mode: "live",
    baseUrl: base,
    health: () => call<Health>(base, "/api/health"),
    config: () => call<TabConfig>(base, "/api/config"),
    createAccount: (profile) => call<AccountState>(base, "/api/accounts", { method: "POST", body: { profile } }),
    getAccount: (account) => call<AccountState>(base, `/api/accounts/${enc(account)}`),
    getByTab: (tab) => call<AccountState>(base, `/api/tabs/${enc(tab)}`),
    topup: (account, returnUrl) => call<TopupResult>(base, `/api/accounts/${enc(account)}/topups`, { method: "POST", body: { return_url: returnUrl, packs: 1 } }),
    openTab: (account, limitUnits, label) => call<AccountState>(base, `/api/accounts/${enc(account)}/tabs`, { method: "POST", body: { limit_units: limitUnits, label } }),
    run: (tab, rounds) => call<AccountState>(base, `/api/tabs/${enc(tab)}/run`, { method: "POST", body: { rounds, pace: "normal" } }),
    approve: (tab, body: ApproveBody) => call<AccountState>(base, `/api/tabs/${enc(tab)}/approve`, { method: "POST", body }),
    close: (tab) => call<AccountState>(base, `/api/tabs/${enc(tab)}/close`, { method: "POST", body: {} }),
    naive: (account, limitUnits, rounds) => call<NaiveRun>(base, `/api/accounts/${enc(account)}/naive-run`, { method: "POST", body: { limit_units: limitUnits, rounds } }),
  };
}

/** True when the build was given a real API to talk to. */
export const hasLiveApi = ENV_URL.length > 0;

export function forcePreview(on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(FORCE_PREVIEW_KEY, "1");
    else window.sessionStorage.removeItem(FORCE_PREVIEW_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Live API when NEXT_PUBLIC_SOLISTAIR_API_URL is set, otherwise the labelled preview mock. Browser only. */
export function getApi(): TabApi {
  let forced = false;
  try {
    forced = window.sessionStorage.getItem(FORCE_PREVIEW_KEY) === "1";
  } catch {
    /* storage unavailable */
  }
  return hasLiveApi && !forced ? liveApi(ENV_URL) : previewApi;
}
