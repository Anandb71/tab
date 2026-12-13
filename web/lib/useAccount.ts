"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getApi } from "./api";
import { ApiFailure, type ApproveBody, type NaiveRun, type TabApi, type TabConfig } from "./contract";
import { resetPreview } from "./preview";
import type { AccountState, ProfileId } from "./types";

const ACCOUNT_KEY = "solistair.account";

export interface Notice {
  tone: "info" | "problem";
  text: string;
}

function remember(id: string | null) {
  try {
    if (id) window.localStorage.setItem(ACCOUNT_KEY, id);
    else window.localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    /* storage unavailable: the id lives in memory for this visit */
  }
}

// The API words its errors for developers. These are the ones a buyer can actually reach.
const PLAIN: Record<string, string> = {
  funding_required: "The prepaid balance does not cover that limit. Buy a pack, then approve.",
  insufficient_funds: "That limit is more than the prepaid balance available.",
  tab_not_cut_off: "Already approved. Nothing is waiting on this tab.",
  tab_already_open: "A tab is already open, or the last one is still settling.",
  work_in_progress: "A round is still running. Close out when it finishes.",
};

function describe(e: unknown): string {
  if (e instanceof ApiFailure) return PLAIN[e.code] ?? e.message;
  return "Something went wrong. Try again.";
}

/**
 * One pattern for the whole app, as the API contract asks: POST an action,
 * render the AccountState it returns, and keep polling at the pace the server suggests.
 */
export function useAccount() {
  const apiRef = useRef<TabApi | null>(null);
  const [mode, setMode] = useState<"live" | "preview" | null>(null);
  const [config, setConfig] = useState<TabConfig | null>(null);
  const [state, setState] = useState<AccountState | null>(null);
  const [ready, setReady] = useState(false);
  const [unreachable, setUnreachable] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Boot: pick the API, load config, restore the buyer from the URL or storage.
  useEffect(() => {
    let cancelled = false;
    const api = getApi();
    apiRef.current = api;
    setMode(api.mode);

    (async () => {
      try {
        const cfg = await api.config();
        if (cancelled) return;
        setConfig(cfg);
      } catch (e) {
        if (cancelled) return;
        setUnreachable(e instanceof ApiFailure ? e.message : "Can't reach the SOLISTAIR API.");
        setReady(true);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const fromUrl = params.get("account");
      const topup = params.get("topup");
      let id: string | null = fromUrl;
      if (!id) {
        try {
          id = window.localStorage.getItem(ACCOUNT_KEY);
        } catch {
          id = null;
        }
      }
      if (topup === "success") setNotice({ tone: "info", text: "Payment received. Your pack is credited." });
      if (topup === "pending") setNotice({ tone: "info", text: "Payment is still confirming. The balance updates here when it lands." });
      if (topup === "cancelled") setNotice({ tone: "info", text: "Checkout was cancelled. Nothing was charged." });
      if (fromUrl || topup) window.history.replaceState(null, "", window.location.pathname);

      if (id) {
        try {
          const s = await api.getAccount(id);
          if (cancelled) return;
          setState(s);
          remember(s.account.id);
        } catch {
          remember(null); // a stale id: start over quietly
        }
      }
      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Poll at the server's suggested pace; pause while the page is hidden.
  const accountId = state?.account.id;
  const pollMs = state?.poll_ms;
  useEffect(() => {
    if (!accountId || !pollMs) return;
    const api = apiRef.current;
    if (!api) return;
    let stopped = false;
    const wait = Math.min(Math.max(pollMs, 200), 8000);
    const timer = window.setTimeout(async () => {
      if (document.hidden) {
        if (!stopped) setState((s) => (s ? { ...s } : s)); // re-arm the timer
        return;
      }
      try {
        const next = await api.getAccount(accountId);
        if (!stopped) setState(next);
      } catch {
        if (!stopped) setState((s) => (s ? { ...s } : s)); // keep trying
      }
    }, wait);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [accountId, pollMs, state]);

  const act = useCallback(async <T,>(name: string, fn: (api: TabApi) => Promise<T>): Promise<T | null> => {
    const api = apiRef.current;
    if (!api) return null;
    setBusy(name);
    setNotice(null);
    try {
      return await fn(api);
    } catch (e) {
      setNotice({ tone: "problem", text: describe(e) });
      // A conflict means the screen was stale: show what is true now.
      if (e instanceof ApiFailure && e.status === 409 && state) {
        try {
          setState(await api.getAccount(state.account.id));
        } catch {
          /* keep the current screen */
        }
      }
      return null;
    } finally {
      setBusy(null);
    }
  }, [state]);

  const createAccount = useCallback(
    (profile: ProfileId) =>
      act("create", async (api) => {
        const s = await api.createAccount(profile);
        remember(s.account.id);
        setState(s);
      }),
    [act],
  );

  const topup = useCallback(
    () =>
      act("topup", async (api) => {
        if (!state) return;
        const out = await api.topup(state.account.id, window.location.origin + window.location.pathname);
        if (out.checkout_url) {
          window.location.assign(out.checkout_url);
          return;
        }
        if (out.state) setState(out.state);
      }),
    [act, state],
  );

  const openTab = useCallback(
    (limitUnits: number, label?: string) =>
      act("open", async (api) => {
        if (state) setState(await api.openTab(state.account.id, limitUnits, label));
      }),
    [act, state],
  );

  const run = useCallback(
    (rounds: string[]) =>
      act("run", async (api) => {
        if (state?.tab) setState(await api.run(state.tab.id, rounds));
      }),
    [act, state],
  );

  const approve = useCallback(
    (body: ApproveBody) =>
      act("approve", async (api) => {
        if (state?.tab) setState(await api.approve(state.tab.id, body));
      }),
    [act, state],
  );

  const close = useCallback(
    () =>
      act("close", async (api) => {
        if (state?.tab) setState(await api.close(state.tab.id));
      }),
    [act, state],
  );

  const naive = useCallback(
    (limitUnits: number, rounds: string[]): Promise<NaiveRun | null> =>
      act("naive", async (api) => (state ? api.naive(state.account.id, limitUnits, rounds) : Promise.reject(new Error("no account")))),
    [act, state],
  );

  const startOver = useCallback(() => {
    remember(null);
    if (apiRef.current?.mode === "preview") resetPreview();
    setState(null);
    setNotice(null);
  }, []);

  return { mode, config, state, ready, unreachable, busy, notice, setNotice, createAccount, topup, openTab, run, approve, close, naive, startOver };
}

export type AccountController = ReturnType<typeof useAccount>;
