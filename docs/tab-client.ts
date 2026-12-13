// A small typed client for the Tab API. No UI and no dependencies: copy this file and
// src/types.ts into the frontend, or import them from here. Everything it does is
// described in docs/FRONTEND.md.
//
//   const tab = createTabClient("https://api.solistair.cv");
//   const state = await tab.createAccount("us");
//   const stop = tab.watch(state.account.id, (s) => render(s));

import type { AccountState, ApiError, ProfileId } from "../src/types";

export class TabError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    /** Extra fields from the error body, e.g. `shortfall` on a 402. */
    public details: Record<string, unknown>,
  ) {
    super(message);
  }
}

export function createTabClient(baseUrl: string) {
  const base = baseUrl.replace(/\/+$/, "");

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(base + path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = (json as ApiError).error ?? { code: "unknown", message: res.statusText };
      const { code, message, ...details } = err;
      throw new TabError(res.status, code, message, details);
    }
    return json as T;
  }

  return {
    /** Profiles, prices, the job and its rounds, default numbers, the vocabulary. */
    config: () => call<Record<string, any>>("GET", "/api/config"),

    createAccount: (profile: ProfileId) => call<AccountState>("POST", "/api/accounts", { profile }),
    state: (account: string) => call<AccountState>("GET", `/api/accounts/${account}`),
    stateByTab: (tab: string) => call<AccountState>("GET", `/api/tabs/${tab}`),

    /** Returns the Stripe Checkout URL to send the browser to. Stripe comes back to `returnUrl` with ?account=&topup=. */
    startTopup: (account: string, returnUrl: string, packs = 1) =>
      call<{ checkout_url: string; checkout_session: string }>("POST", `/api/accounts/${account}/topups`, {
        return_url: returnUrl,
        packs,
      }),
    /** Sandbox shortcut for development: funds a pack without the Checkout page. */
    testTopup: (account: string, packs = 1) => call<AccountState>("POST", `/api/accounts/${account}/test-topup`, { packs }),

    openTab: (account: string, limitUnits: number, label?: string) =>
      call<AccountState>("POST", `/api/accounts/${account}/tabs`, { limit_units: limitUnits, label }),
    /** Orders rounds at the same moment. Returns at once; follow progress with `watch`. */
    run: (tab: string, rounds: string[], pace?: "fast" | "normal" | "slow") =>
      call<AccountState>("POST", `/api/tabs/${tab}/run`, { rounds, pace }),
    /** The buyer's "another round". `version` is `tab.version` from the state on screen. */
    approve: (tab: string, version: number, choice: { option: "exact" | "buffer" } | { limit_units: number }) =>
      call<AccountState>("POST", `/api/tabs/${tab}/approve`, { version, ...choice }),
    close: (tab: string) => call<AccountState>("POST", `/api/tabs/${tab}/close`),
    void: (tab: string) => call<AccountState>("POST", `/api/tabs/${tab}/void`),

    /** The same orders with "check the balance, then spend" logic. Touches nothing real. */
    naiveRun: (account: string, limitUnits: number, rounds: string[]) =>
      call<Record<string, any>>("POST", `/api/accounts/${account}/naive-run`, { limit_units: limitUnits, rounds }),
    /** A live read of what Stripe holds for this buyer, with Dashboard links. Slower: call on demand. */
    stripe: (account: string) => call<Record<string, any>>("GET", `/api/accounts/${account}/stripe`),

    /**
     * Polls the account and calls `onState` with every fresh state, at the pace the server
     * suggests (`poll_ms`). Returns a function that stops it.
     */
    watch(account: string, onState: (s: AccountState) => void, onError?: (e: unknown) => void): () => void {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const tick = async () => {
        if (stopped) return;
        let wait = 1500;
        try {
          const s = await call<AccountState>("GET", `/api/accounts/${account}`);
          if (stopped) return;
          onState(s);
          wait = s.poll_ms;
        } catch (e) {
          onError?.(e);
        }
        timer = setTimeout(tick, wait);
      };
      void tick();
      return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
      };
    },
  };
}
