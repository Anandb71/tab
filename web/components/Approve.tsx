"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Space } from "./Space";
import { Panel, Pill, Spinner } from "./ui";
import { getApi } from "@/lib/api";
import { ApiFailure, type TabApi } from "@/lib/contract";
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

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <Space />

      <Panel bare className="relative w-full max-w-md" as="div">
        <div className="flex items-center justify-between">
          <span className="chrome-text text-[16px] font-semibold tracking-[0.16em] [font-stretch:120%]">SOLISTAIR</span>
          {api.current && <Pill tone={api.current.mode === "preview" ? "outline" : "quiet"}>{api.current.mode === "preview" ? "Preview data" : "Stripe sandbox"}</Pill>}
        </div>

        {!loaded && (
          <div className="flex h-40 items-center justify-center text-steel">
            <Spinner />
          </div>
        )}

        {loaded && !tabId && <Message title="This link is missing its tab" text="Open the approval link or scan the code from the dashboard again." />}

        {loaded && tabId && !state && <Message title="Couldn't load this tab" text={problem ?? "Check the link and try again."} />}

        {loaded && state && approved && (
          <div className="rise mt-8">
            <h1 className="title text-[30px] text-chrome">Approved</h1>
            <p className="nums mt-3 text-[17px] leading-relaxed text-silver">
              The limit is now {tab?.limit.formatted ?? approved}. The refused round is resuming on its own, and no card was charged.
            </p>
          </div>
        )}

        {loaded && state && !approved && cut && tab && (
          <div className="rise mt-8">
            <p className="text-[14px] text-steel">{state.account.profile.buyer_name}</p>
            <h1 className="title mt-1 text-[28px] text-chrome">Another round?</h1>
            <p className="nums mt-3 text-[16px] leading-relaxed text-silver">
              {tab.label}: the {cut.round_label} round needs {cut.needed.formatted} and {cut.room.formatted} is left under the {tab.limit.formatted} limit. Nothing was spent on it.
            </p>

            {cut.payment_needed.units > 0 ? (
              <p className="nums mt-6 text-[15px] text-chrome">The prepaid balance is {cut.payment_needed.formatted} short. Buy a pack from the dashboard first.</p>
            ) : (
              <div className="mt-7 space-y-3">
                {cut.options.map((o, i) => (
                  <button key={o.id} type="button" className={`btn w-full ${i === 0 ? "btn-chrome" : "btn-glass"}`} disabled={busy !== null} onClick={() => approve(o.id, o.limit.formatted)}>
                    {busy === o.id && <Spinner />}
                    {o.id === "buffer" ? `${o.label}, with headroom` : o.label}
                  </button>
                ))}
                <p className="nums pt-1 text-[13px] leading-snug text-steel">No card payment. This releases {cut.available_outside_tab.formatted} you already prepaid.</p>
              </div>
            )}
          </div>
        )}

        {loaded && state && !approved && !cut && (
          <Message
            title={tab ? "Nothing to approve" : "This tab is closed"}
            text={tab ? `${tab.label} is running within its ${tab.limit.formatted} limit. This page will ask if a round is cut off.` : "It has been closed out, so there is nothing left to approve."}
          />
        )}

        {problem && state && <p role="alert" className="mt-5 text-[14px] text-chrome">{problem}</p>}
      </Panel>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="rise mt-8">
      <h1 className="title text-[26px] text-chrome">{title}</h1>
      <p className="nums mt-3 text-[16px] leading-relaxed text-silver">{text}</p>
    </div>
  );
}
