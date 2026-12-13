"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Backdrop } from "./Backdrop";
import { Facts, Panel, Pill, Spinner } from "./ui";
import { getApi } from "@/lib/api";
import { ApiFailure, type TabApi } from "@/lib/contract";
import { money } from "@/lib/money";
import type { AccountState } from "@/lib/types";

/**
 * The approval page a buyer opens on a second device. It needs only the tab id,
 * so a link or QR code is enough to get here.
 */
export function Approve() {
  const api = useRef<TabApi | null>(null);
  const [tabId, setTabId] = useState<string | null>(null);
  const [state, setState] = useState<AccountState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [approved, setApproved] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async (id: string) => {
    try {
      setState(await api.current!.getByTab(id));
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : "Couldn't load this tab.");
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    api.current = getApi();
    const id = new URLSearchParams(window.location.search).get("tab");
    setTabId(id);
    if (!id) {
      setLoaded(true);
      return;
    }
    load(id);
    const timer = window.setInterval(() => !document.hidden && load(id), 2500);
    return () => window.clearInterval(timer);
  }, [load]);

  const tab = state?.tab && state.tab.id === tabId ? state.tab : null;
  const cut = tab?.cut_off;

  const approve = async (option: "exact" | "buffer", label: string) => {
    if (!tab) return;
    setBusy(option);
    try {
      setState(await api.current!.approve(tab.id, { option, version: tab.version }));
      setApproved(label);
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : "The approval didn't go through. Try again.");
      if (tabId) load(tabId);
    } finally {
      setBusy(null);
    }
  };

  const profile = state?.account.profile;

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center px-5 py-8 sm:px-6 sm:py-12">
      <Backdrop />

      <Panel bare className="relative w-full max-w-md" as="div">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold tracking-[0.18em] text-chrome">SOLISTAIR</span>
          {api.current && <Pill tone={api.current.mode === "preview" ? "outline" : "quiet"}>{api.current.mode === "preview" ? "Preview data" : "Stripe sandbox"}</Pill>}
        </div>

        {!loaded && (
          <div className="flex h-40 items-center justify-center text-steel">
            <Spinner />
          </div>
        )}

        {loaded && !tabId && <Message title="Link is missing its tab" text="Scan the code on the dashboard again." />}

        {loaded && tabId && !state && <Message title="Couldn't load this tab" text={problem ?? "Check the link."} />}

        {loaded && state && profile && approved && (
          <div className="rise mt-8">
            <h1 className="title text-[28px] text-chrome sm:text-[30px]">Approved</h1>
            <Facts
              className="mt-5"
              rows={[
                ["Limit", tab?.limit.formatted ?? approved],
                ["Card charged", money(0, profile).formatted],
                ["Round", "Resuming"],
              ]}
            />
          </div>
        )}

        {loaded && state && profile && !approved && cut && tab && (
          <div className="rise mt-8">
            <p className="text-[14px] text-steel">{profile.buyer_name}</p>
            <h1 className="title mt-1 text-[26px] text-chrome sm:text-[28px]">{cut.round_label} is cut off</h1>
            <Facts
              className="mt-5"
              rows={[
                ["Job", tab.label],
                ["Round needs", cut.needed.formatted],
                ["Room under the limit", cut.room.formatted],
                ["Spent on this round", money(0, profile).formatted],
                ["Limit now", tab.limit.formatted],
                ["Limit required", cut.min_limit.formatted],
                ...(cut.payment_needed.units > 0 ? ([["Prepaid balance short by", cut.payment_needed.formatted]] as [string, string][]) : []),
              ]}
            />

            {cut.payment_needed.units > 0 ? (
              <p className="label mt-6">Buy a pack from the dashboard, then approve.</p>
            ) : (
              <div className="mt-6 space-y-3">
                {cut.options.map((o, i) => (
                  <button key={o.id} type="button" className={`btn w-full ${i === 0 ? "btn-chrome" : "btn-glass"}`} disabled={busy !== null} onClick={() => approve(o.id, o.limit.formatted)}>
                    {busy === o.id && <Spinner />}
                    {o.id === "buffer" ? `${o.limit.formatted} with headroom` : `Raise limit to ${o.limit.formatted}`}
                  </button>
                ))}
                <p className="label pt-1">No card payment. {cut.available_outside_tab.formatted} prepaid is available outside this tab.</p>
              </div>
            )}
          </div>
        )}

        {loaded && state && !approved && !cut && <Message title={tab ? "Nothing to approve" : "Tab closed"} text={tab ? `Running within its ${tab.limit.formatted} limit.` : undefined} />}

        {problem && state && (
          <p role="alert" className="mt-5 text-[14px] text-chrome">
            {problem}
          </p>
        )}
      </Panel>
    </div>
  );
}

function Message({ title, text }: { title: string; text?: string }) {
  return (
    <div className="rise mt-8">
      <h1 className="title text-[26px] text-chrome">{title}</h1>
      {text && <p className="nums mt-3 text-[15px] leading-relaxed text-steel">{text}</p>}
    </div>
  );
}
