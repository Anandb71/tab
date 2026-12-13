"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Backdrop } from "./Backdrop";
import { Facts, Pill, Spinner } from "./ui";
import { getApi } from "@/lib/api";
import { ApiFailure, type TabApi } from "@/lib/contract";
import { money } from "@/lib/money";
import type { AccountState, BuyerProfile, Round, Tab } from "@/lib/types";

/**
 * The approval page a buyer opens on a phone from the QR code on the dashboard.
 * It needs only the tab id.
 */
export function Approve() {
  const api = useRef<TabApi | null>(null);
  const [tabId, setTabId] = useState<string | null>(null);
  const [state, setState] = useState<AccountState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState<string | null>(null);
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
    const timer = window.setInterval(() => !document.hidden && load(id), 2000);
    return () => window.clearInterval(timer);
  }, [load]);

  const tab = state?.tab && state.tab.id === tabId ? state.tab : null;
  const cut = tab?.cut_off;
  const profile = state?.account.profile;

  const approve = async (option: "exact" | "buffer") => {
    if (!tab || !cut) return;
    setBusy(option);
    try {
      const key = cut.round_key;
      setState(await api.current!.approve(tab.id, { option, version: tab.version }));
      setRoundKey(key);
      setProblem(null);
    } catch (e) {
      setProblem(e instanceof ApiFailure ? e.message : "The approval didn't go through. Try again.");
      if (tabId) load(tabId);
    } finally {
      setBusy(null);
    }
  };

  const lastApproval = tab?.approvals.at(-1);
  // The round to follow after approval: the one approved here, else the latest one that is not finished.
  const followed: Round | undefined = tab
    ? (roundKey ? tab.rounds.find((r) => r.key === roundKey) : undefined) ?? [...tab.rounds].reverse().find((r) => r.state === "running" || r.state === "queued") ?? (lastApproval ? tab.rounds.at(-1) : undefined)
    : undefined;

  let body: ReactNode;
  if (!loaded) {
    body = (
      <div className="flex h-40 items-center justify-center text-steel">
        <Spinner />
      </div>
    );
  } else if (!tabId) {
    body = <Message title="This link has no tab" text="Scan the code on the dashboard again." />;
  } else if (!state || !profile) {
    body = <Message title="No tab with this id" text="Scan the code on the dashboard again." />;
  } else if (!tab) {
    body = <Message name={profile.buyer_name} title="This tab is closed" text="A newer tab is open on this account." />;
  } else if (roundKey || (!cut && tab.state === "open" && lastApproval)) {
    body = <Approved tab={tab} profile={profile} round={followed} here={roundKey !== null} />;
  } else if (cut) {
    body = <Decide tab={tab} profile={profile} busy={busy} onApprove={approve} />;
  } else if (tab.state === "open") {
    body = (
      <Message name={profile.buyer_name} title="Nothing to approve">
        <Facts
          className="mt-5"
          rows={[
            ["Limit", tab.limit.formatted],
            ["Spent", tab.spent.formatted],
            ["Room left", tab.room.formatted],
          ]}
        />
      </Message>
    );
  } else {
    body = (
      <Message name={profile.buyer_name} title={tab.state === "closing" ? "This tab is closing" : "This tab is closed"}>
        <Facts
          className="mt-5"
          rows={[
            ["Limit", tab.limit.formatted],
            ["Spent", (tab.check?.used ?? tab.spent).formatted],
          ]}
        />
      </Message>
    );
  }

  return (
    <div className="relative flex min-h-[100dvh] justify-center px-5 pb-8 pt-6 sm:items-center sm:px-6 sm:py-12">
      <Backdrop />

      <main className="relative flex w-full max-w-[26rem] flex-col">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold tracking-[0.18em] text-chrome">SOLISTAIR</span>
          {api.current && <Pill tone={api.current.mode === "preview" ? "outline" : "quiet"}>{api.current.mode === "preview" ? "Preview data" : "Stripe sandbox"}</Pill>}
        </div>

        {body}

        {problem && state && (
          <p role="alert" className="mt-5 text-[14px] text-chrome">
            {problem}
          </p>
        )}
      </main>
    </div>
  );
}

function Decide({ tab, profile, busy, onApprove }: { tab: Tab; profile: BuyerProfile; busy: string | null; onApprove: (o: "exact" | "buffer") => void }) {
  const c = tab.cut_off!;
  const name = c.round_label.replace(/, ([^,]*)$/, " and $1");
  const used = tab.limit.units - c.room.units;

  return (
    <div className="rise mt-7">
      <p className="text-[14px] text-steel">{profile.buyer_name}</p>
      <h1 className="title mt-1 text-[28px] leading-tight text-chrome">
        {name} {c.round_label.includes(",") ? "are" : "is"} cut off
      </h1>

      <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-white/12 py-4">
        {[
          ["Needs", c.needed.formatted],
          ["Room left", c.room.formatted],
          ["Short by", money(Math.max(0, c.needed.units - c.room.units), profile).formatted],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[12px] text-steel">{k}</dt>
            <dd className="figure mt-1 truncate text-[clamp(17px,5.4vw,24px)] text-chrome">{v}</dd>
          </div>
        ))}
      </dl>

      {c.payment_needed.units > 0 ? (
        <>
          <Facts
            className="mt-4"
            rows={[
              ["Prepaid outside this tab", c.available_outside_tab.formatted],
              ["Balance short by", c.payment_needed.formatted],
            ]}
          />
          <p className="mt-5 text-[14px] text-steel">Buy a pack on the dashboard, then approve here.</p>
        </>
      ) : (
        <>
          <ul className="mt-2">
            {c.options.map((o, i) => (
              <li key={o.id} className="border-b border-white/8 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] text-chrome">{o.id === "buffer" ? "With headroom" : "Exact"}</span>
                  <span className="figure text-[15px] text-chrome">{o.limit.formatted}</span>
                </div>
                <div className="nums mt-0.5 flex items-baseline justify-between gap-3 text-[13px] text-steel">
                  <span>New limit</span>
                  <span>room after {money(Math.max(0, o.limit.units - used - c.needed.units), profile).formatted}</span>
                </div>
                <button
                  type="button"
                  className={`btn mt-3 min-h-12 w-full ${i === 0 ? "btn-chrome" : "btn-glass"}`}
                  disabled={busy !== null}
                  onClick={() => onApprove(o.id)}
                >
                  {busy === o.id && <Spinner />}
                  Approve {o.limit.formatted}
                </button>
              </li>
            ))}
          </ul>
          <p className="nums mt-4 text-[13px] leading-relaxed text-steel">
            No card is charged. The approval draws on {c.available_outside_tab.formatted} already prepaid.
          </p>
        </>
      )}
    </div>
  );
}

function Approved({ tab, profile, round, here }: { tab: Tab; profile: BuyerProfile; round?: Round; here: boolean }) {
  const a = tab.approvals.at(-1);
  const at = a ? new Date(a.at).toLocaleTimeString(profile.locale, { hour: "numeric", minute: "2-digit", second: "2-digit" }) : null;
  const done = round?.done.units ?? 0;
  const max = round?.max.units ?? 0;
  const finished = round?.state === "done";
  const pct = max > 0 ? Math.min(100, (done / max) * 100) : 0;
  const fmt = (n: number) => n.toLocaleString(profile.locale);

  return (
    <div className="rise mt-7">
      <p className="text-[14px] text-steel">{profile.buyer_name}</p>
      <h1 className="title mt-1 text-[28px] leading-tight text-chrome">{here ? "Approved" : "Already approved"}</h1>
      {a && (
        <p className="nums mt-2 text-[15px] leading-relaxed text-steel">
          Limit raised from <span className="text-chrome">{a.from.formatted}</span> to <span className="text-chrome">{a.to.formatted}</span>
          {at && <> at {at}</>}. No card charged.
        </p>
      )}

      {round && (
        <div className="mt-6 border-y border-white/12 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[14px] text-chrome">{round.label}</span>
            <span className="text-[13px] text-steel">{finished ? "Done" : round.state === "queued" ? "Starting" : "Running"}</span>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/12">
            <div className="h-full rounded-full bg-chrome transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
          <p className="figure mt-3 text-[24px] text-chrome">
            {fmt(done)} <span className="text-[15px] text-steel">of {fmt(max)} listings</span>
          </p>
        </div>
      )}

      <Facts
        className="mt-4"
        rows={[
          ["Spent on this tab", tab.spent.formatted],
          ["Room left", tab.room.formatted],
        ]}
      />
    </div>
  );
}

function Message({ name, title, text, children }: { name?: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="rise mt-7">
      {name && <p className="text-[14px] text-steel">{name}</p>}
      <h1 className="title mt-1 text-[28px] leading-tight text-chrome">{title}</h1>
      {text && <p className="mt-2 text-[15px] leading-relaxed text-steel">{text}</p>}
      {children}
    </div>
  );
}
