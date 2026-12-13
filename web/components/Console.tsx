"use client";

import { useState } from "react";
import { Space } from "./Space";
import { Gauge } from "./Gauge";
import { LiquidGlass } from "./LiquidGlass";
import { BuyPack, CutOff, OpenTab, OrderRounds, Settling, TheCheck, Welcome } from "./Stages";
import { Out, Panel, Pill, Spinner, useTween } from "./ui";
import { forcePreview } from "@/lib/api";
import type { NaiveRun, TabConfig } from "@/lib/contract";
import { clock, money, units } from "@/lib/money";
import type { AccountState, BuyerProfile, FeedEvent, Round, Tab } from "@/lib/types";
import { useAccount, type AccountController } from "@/lib/useAccount";

type Stage = "welcome" | "pack" | "open" | "order" | "pouring" | "cut_off" | "ready" | "settling" | "check";

function stageOf(state: AccountState | null, seenCheck: string | null, buying: boolean): Stage {
  if (!state) return "welcome";
  const tab = state.tab;
  if (!tab) {
    const last = state.history[0];
    if (last && last.id !== seenCheck) return "check";
    if (buying || state.balance.available.units <= 0) return "pack";
    return "open";
  }
  if (tab.state === "closing") return "settling";
  if (tab.state === "cut_off") return "cut_off";
  if (tab.rounds.some((r) => r.state === "running" || r.state === "queued")) return "pouring";
  if (tab.rounds.length === 0) return "order";
  return "ready";
}

const STEPS = ["Pack", "Tab", "Rounds", "Check"];
const STEP_OF: Record<Stage, number> = { welcome: -1, pack: 0, open: 1, order: 2, pouring: 2, cut_off: 2, ready: 2, settling: 3, check: 3 };

export function Console() {
  const ctl = useAccount();
  const { state, config, mode } = ctl;
  const [seenCheck, setSeenCheck] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  const stage = stageOf(state, seenCheck, buying);
  const preview = mode === "preview";
  const profile = state?.account.profile;
  const tab = state?.tab ?? null;

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <Space />

      <div className="relative mx-auto max-w-[1240px] px-4 pb-24 sm:px-8">
        <Header ctl={ctl} step={STEP_OF[stage]} profile={profile} preview={preview} />

        {!ctl.ready && (
          <div className="flex h-[50vh] items-center justify-center text-steel">
            <Spinner />
          </div>
        )}

        {ctl.ready && ctl.unreachable && <Unreachable message={ctl.unreachable} />}

        {ctl.ready && !ctl.unreachable && config && (
          <main className="mt-10 grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0">
              {ctl.notice && (
                <div role="status" className={`rise mb-2 flex items-start justify-between gap-4 border-l-2 py-1 pl-4 text-[15px] ${ctl.notice.tone === "problem" ? "border-chrome text-chrome" : "border-white/30 text-silver"}`}>
                  <span>{ctl.notice.text}</span>
                  <button type="button" className="link shrink-0 text-[14px]" onClick={() => ctl.setNotice(null)}>
                    Dismiss
                  </button>
                </div>
              )}

              <Panel label="Current step">
                {stage === "welcome" && <Welcome config={config} ctl={ctl} />}
                {stage === "pack" && profile && <BuyPack profile={profile} config={config} ctl={{ ...ctl, topup: () => ctl.topup().finally(() => setBuying(false)) }} preview={preview} />}
                {stage === "open" && state && <OpenTab state={state} config={config} ctl={ctl} />}
                {stage === "check" && state && (
                  <TheCheck tab={state.history[0]} preview={preview} onNext={() => setSeenCheck(state.history[0].id)} />
                )}
                {tab && profile && <TabHero tab={tab} profile={profile} config={config} ctl={ctl} stage={stage} onBuyPack={() => ctl.topup()} />}
              </Panel>

              {tab && tab.rounds.length > 0 && <Rounds tab={tab} unitLabel={config.job.unit_label} />}
              {state && profile && <Compare config={config} profile={profile} ctl={ctl} tab={tab ?? state.history[0] ?? null} />}
            </div>

            <aside className="max-lg:border-t max-lg:border-white/10 lg:border-l lg:border-white/10 lg:pl-10" aria-label="Account">
              {state ? (
                <>
                  <Balance state={state} onBuy={() => (tab ? ctl.topup() : setBuying(true))} busy={ctl.busy !== null} canBuy={stage !== "pack"} />
                  <OnStripe state={state} preview={preview} />
                  <Feed feed={state.feed} />
                </>
              ) : (
                <HowItWorks unitLabel={config.job.unit_label} />
              )}
            </aside>
          </main>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

function Header({ ctl, step, profile, preview }: { ctl: AccountController; step: number; profile?: BuyerProfile; preview: boolean }) {
  return (
    <header className="sticky top-3 z-20 pt-3">
      <LiquidGlass className="flex items-center justify-between gap-4 px-5 py-2.5 sm:px-6">
        <div className="flex items-center gap-6">
          <span className="chrome-text text-[16px] font-semibold tracking-[0.16em] [font-stretch:120%]">SOLISTAIR</span>
          <ol className="hidden items-center gap-1 md:flex" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2 rounded-full px-3 py-1 text-[14px] transition ${i === step ? "bg-white/12 text-chrome" : i < step ? "text-silver" : "text-steel/70"}`}>
                <span className={`nums flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${i < step ? "bg-chrome text-black" : i === step ? "shadow-[inset_0_0_0_1.5px_#f4f5f7] text-chrome" : "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)]"}`}>
                  {i < step ? "✓" : i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        <div className="flex items-center gap-3">
          {profile && (
            <span className="hidden text-right leading-tight sm:block">
              <span className="block text-[14px] text-chrome">{profile.buyer_name}</span>
              <span className="block text-[12px] text-steel">
                {profile.city}, paying in {profile.currency.toUpperCase()}
              </span>
            </span>
          )}
          {ctl.mode && <Pill tone={preview ? "outline" : "quiet"}>{preview ? "Preview data" : "Stripe sandbox"}</Pill>}
          {profile && (
            <button type="button" className="btn btn-glass !min-h-9 !px-4 text-[14px]" onClick={ctl.startOver}>
              Start over
            </button>
          )}
        </div>
      </LiquidGlass>
    </header>
  );
}

function Unreachable({ message }: { message: string }) {
  return (
    <Panel className="mt-10 max-w-2xl">
      <h1 className="title text-[30px] text-chrome">The SOLISTAIR API isn&rsquo;t answering</h1>
      <p className="mt-3 text-[17px] text-silver">{message} Start the backend, or check NEXT_PUBLIC_SOLISTAIR_API_URL, then reload.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn btn-chrome" onClick={() => window.location.reload()}>
          Reload
        </button>
        <button
          type="button"
          className="btn btn-glass"
          onClick={() => {
            forcePreview(true);
            window.location.reload();
          }}
        >
          Look around with preview data
        </button>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// The open tab
// ---------------------------------------------------------------------------

function TabHero({ tab, profile, config, ctl, stage, onBuyPack }: { tab: Tab; profile: BuyerProfile; config: TabConfig; ctl: AccountController; stage: Stage; onBuyPack: () => void }) {
  // The API adds to tab.spent as each listing finishes, so spent already includes rounds in flight.
  // Summing the rounds gives the same figure and also covers a source that only commits at the end.
  const poured = useTween(Math.max(tab.spent.units, tab.rounds.reduce((n, r) => n + r.done.units, 0)), 260);
  const approveUrl = typeof window === "undefined" ? "" : `${window.location.origin}/approve?tab=${encodeURIComponent(tab.id)}`;

  const status =
    stage === "settling" ? { text: "Settling", tone: "quiet" as const, live: true }
    : stage === "cut_off" ? { text: "Cut off", tone: "bright" as const, live: false }
    : stage === "pouring" ? { text: "Pouring", tone: "quiet" as const, live: true }
    : { text: "Open", tone: "quiet" as const, live: false };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Pill tone={status.tone} live={status.live}>{status.text}</Pill>
        {tab.last_call && <Pill tone="outline">Last call</Pill>}
        <h1 className="ml-1 text-[15px] text-silver">{tab.label}</h1>
      </div>
      <div className="mt-6">
        <div className="figure chrome-text pb-1 text-[64px] sm:text-[104px]">{money(Math.round(poured), profile).formatted}</div>
        <div className="nums mt-2 text-[17px] text-steel">
          poured, of a <span className="text-chrome">{tab.limit.formatted}</span> limit
        </div>
      </div>

      <div className="mt-8">
        <Gauge tab={tab} profile={profile} unitLabel={config.job.unit_label} />
      </div>

      <div className="mt-10 border-t border-white/10 pt-9">
        {stage === "order" && <OrderRounds tab={tab} config={config} profile={profile} ctl={ctl} />}
        {stage === "pouring" && (
          <p className="max-w-[60ch] text-[17px] leading-relaxed text-silver" aria-live="polite">
            The agent is working. Every {config.job.unit_label} finished is one pour of {profile.unit_price.formatted}, drawn from money that was reserved before the round began.
          </p>
        )}
        {stage === "cut_off" && <CutOff tab={tab} ctl={ctl} onBuyPack={onBuyPack} approveUrl={approveUrl} />}
        {stage === "settling" && <Settling tab={tab} />}
        {stage === "ready" && (
          <div className="rise grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="title text-[26px] text-chrome">Every ordered round is done</h2>
              <p className="nums mt-3 max-w-[44ch] text-[16px] leading-relaxed text-silver">
                Close out to settle {tab.spent.formatted} on Stripe{tab.room.units > 0 ? ` and release the unused ${tab.room.formatted} of the limit` : ""}.
              </p>
              <button type="button" className="btn btn-chrome mt-6" disabled={ctl.busy !== null} onClick={() => ctl.close()}>
                {ctl.busy === "close" && <Spinner />}
                Close out
              </button>
            </div>
            <div>
              <h2 className="text-[15px] font-medium text-chrome">Or keep the tab open and order more</h2>
              <div className="mt-4">
                <OrderRounds tab={tab} config={config} profile={profile} ctl={ctl} compact />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rounds
// ---------------------------------------------------------------------------

const ROUND_WORD: Record<Round["state"], string> = { running: "Pouring", done: "Done", cut_off: "Cut off", queued: "Approved, resuming" };

function Rounds({ tab, unitLabel }: { tab: Tab; unitLabel: string }) {
  return (
    <Panel label="Rounds">
      <h2 className="title text-[20px] text-chrome">Rounds</h2>
      <ul className="mt-5">
        {tab.rounds.map((r) => {
          const ratio = r.max.units ? r.done.units / r.max.units : 0;
          const latest = r.sample[r.sample.length - 1];
          return (
            <li key={r.key} className="glass-inset py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <div className="flex items-baseline gap-3">
                  <span className="text-[17px] font-medium text-chrome">{r.label}</span>
                  <span className={`text-[14px] ${r.state === "cut_off" ? "text-chrome" : "text-steel"}`}>{ROUND_WORD[r.state]}</span>
                </div>
                <div className="nums text-[15px] text-silver">
                  {units(r.done.units)} of {units(r.max.units)} {unitLabel}s
                  <span className="ml-3 text-chrome">{r.state === "cut_off" ? `${r.max.formatted} not reserved` : r.done.formatted}</span>
                </div>
              </div>
              <div className={`mt-3 h-1.5 overflow-hidden rounded-full ${r.state === "cut_off" ? "refused-fill" : "bg-white/8"}`}>
                <div className="h-full rounded-full bg-chrome transition-[width] duration-300 ease-linear" style={{ width: `${ratio * 100}%` }} />
              </div>
              {r.state === "cut_off" && <p className="mt-3 text-[14px] text-steel">Refused before it started. No work was done and nothing was spent.</p>}
              {latest && (
                <p className="mt-3 truncate text-[14px] text-steel">
                  <span className="nums text-silver">{latest.sku}</span>
                  <span className="mx-2">{latest.source}</span>
                  <span className="text-chrome">{latest.output}</span>
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-x-5 text-[13px] text-steel">
                {r.simulated && r.starts > 0 && <span>Simulated workload</span>}
                {r.stripe_meter_event && <span className="nums">Recorded on Stripe&rsquo;s meter at {clock(r.stripe_meter_event.sent_at)}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Side column
// ---------------------------------------------------------------------------

function Balance({ state, onBuy, busy, canBuy }: { state: AccountState; onBuy: () => void; busy: boolean; canBuy: boolean }) {
  const b = state.balance;
  const profile = state.account.profile;
  const available = useTween(b.available.units);
  const rows = [
    { name: "Prepaid", value: b.funded.formatted },
    { name: "Held by the open tab", value: b.held.formatted },
    { name: "Spent on finished work", value: b.spent.formatted },
  ];
  return (
    <Panel label="Balance">
      <h2 className="text-[14px] text-steel">Available to authorize</h2>
      <div className="figure mt-2 text-[44px] text-chrome">{money(Math.round(available), profile).formatted}</div>
      <dl className="mt-5 divide-y divide-white/8">
        {rows.map((r) => (
          <div key={r.name} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[14px] text-steel">{r.name}</dt>
            <dd className="nums text-[15px] text-silver">{r.value}</dd>
          </div>
        ))}
      </dl>
      <p className="nums mt-3 text-[13px] leading-snug text-steel">
        {b.payments === 0 ? "No card payments yet." : `${b.payments} card payment${b.payments === 1 ? "" : "s"} so far.`} Raising a limit never adds one.
      </p>
      {canBuy && (
        <button type="button" className="btn btn-glass mt-5 w-full" disabled={busy} onClick={onBuy}>
          Buy another pack
        </button>
      )}
    </Panel>
  );
}

function OnStripe({ state, preview }: { state: AccountState; preview: boolean }) {
  const tab = state.tab ?? state.history[0];
  const rows: { name: string; id?: string; href?: string }[] = [
    { name: "Customer", id: state.stripe.customer, href: state.stripe.customer_url },
    { name: "Meter", id: state.stripe.meter, href: state.stripe.meter_url },
    { name: "Subscription", id: tab?.stripe.subscription, href: tab?.stripe.subscription_url },
    { name: "Invoice", id: tab?.check?.stripe_invoice?.id, href: tab?.check?.stripe_invoice?.dashboard_url },
  ].filter((r) => r.id);
  return (
    <Panel label="On Stripe">
      <h2 className="title text-[18px] text-chrome">On Stripe</h2>
      <dl className="mt-4 space-y-2.5">
        {rows.map((r) => (
          <div key={r.name} className="flex items-baseline justify-between gap-4">
            <dt className="text-[14px] text-steel">{r.name}</dt>
            <dd className="min-w-0 truncate text-[14px]">
              <Out href={r.href || undefined}>{r.id}</Out>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[13px] leading-snug text-steel">
        {preview ? "Preview data: these ids are placeholders and no Stripe call is made." : "Each id opens the object in the Stripe Dashboard, sandbox mode."}
      </p>
    </Panel>
  );
}

const SOURCE_WORD: Record<FeedEvent["source"], string> = { tab: "Ledger", stripe: "Stripe", webhook: "Webhook" };

function SourceMark({ source }: { source: FeedEvent["source"] }) {
  // Three shapes, no color: filled for SOLISTAIR's own ledger, ring for a Stripe call, diamond for a webhook.
  if (source === "tab") return <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-chrome" />;
  if (source === "stripe") return <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_#f4f5f7]" />;
  return <span className="mt-[7px] h-2 w-2 shrink-0 rotate-45 bg-silver" />;
}

function Feed({ feed }: { feed: FeedEvent[] }) {
  return (
    <Panel label="Activity">
      <div className="flex items-baseline justify-between">
        <h2 className="title text-[18px] text-chrome">Activity</h2>
        <div className="flex gap-3 text-[12px] text-steel" aria-hidden>
          {(["tab", "stripe", "webhook"] as const).map((s) => (
            <span key={s} className="flex items-start gap-1.5">
              <SourceMark source={s} />
              {SOURCE_WORD[s]}
            </span>
          ))}
        </div>
      </div>
      {feed.length === 0 ? (
        <p className="mt-4 text-[14px] text-steel">Nothing yet. Events appear here as the ledger and Stripe move.</p>
      ) : (
        <ol className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
          {feed.map((e) => (
            <li key={e.id} className="flex gap-3">
              <SourceMark source={e.source} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-snug text-silver">
                  <span className="sr-only">{SOURCE_WORD[e.source]}: </span>
                  {e.message}
                </p>
                <p className="nums mt-0.5 text-[12px] text-steel">
                  {clock(e.at)} <span className="ml-1.5">{e.type}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function HowItWorks({ unitLabel }: { unitLabel: string }) {
  const steps = [
    ["Pack", "The buyer prepays once, in their own currency, through Stripe Checkout."],
    ["Tab", "They open a tab with a limit. Paying is not permission to spend: the limit is."],
    ["Rounds", `The agent orders work. Each round reserves its full cost, then pours by the ${unitLabel}. A round that does not fit is cut off before it starts.`],
    ["Check", "On close, only what was used settles on a Stripe invoice. The rest is released."],
  ];
  return (
    <Panel label="How a tab works">
      <h2 className="title text-[18px] text-chrome">How a tab works</h2>
      <ol className="mt-5 space-y-5">
        {steps.map(([name, text], i) => (
          <li key={name} className="flex gap-4">
            <span className="nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-chrome shadow-[inset_0_0_0_1px_rgb(255_255_255/0.4)]">{i + 1}</span>
            <div>
              <div className="text-[15px] font-medium text-chrome">{name}</div>
              <p className="mt-0.5 text-[14px] leading-snug text-steel">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// The comparison: the same job without a tab
// ---------------------------------------------------------------------------

function Compare({ config, profile, ctl, tab }: { config: TabConfig; profile: BuyerProfile; ctl: AccountController; tab: Tab | null }) {
  const [result, setResult] = useState<NaiveRun | null>(null);
  const limitUnits = config.defaults.limit_units;
  const rounds = config.defaults.rounds;
  const labels = config.job.rounds.filter((r) => rounds.includes(r.key)).map((r) => r.label);

  return (
    <Panel label="Comparison without a tab">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="title text-[20px] text-chrome">The same job without a tab</h2>
          <p className="nums mt-2 max-w-[58ch] text-[15px] leading-relaxed text-steel">
            {labels.join(" and ")} ordered at the same moment against a {money(limitUnits, profile).formatted} budget, using &ldquo;check the balance, then spend&rdquo;. It touches neither the ledger nor Stripe.
          </p>
        </div>
        <button type="button" className="btn btn-glass" disabled={ctl.busy !== null} onClick={async () => setResult(await ctl.naive(limitUnits, rounds))}>
          {ctl.busy === "naive" && <Spinner />}
          {result ? "Run it again" : "Run the comparison"}
        </button>
      </div>

      {result && (
        <div className="rise mt-6 grid gap-4 sm:grid-cols-2">
          <div className="glass-inset pt-5">
            <div className="text-[14px] text-steel">Check, then spend</div>
            <div className="figure mt-2 text-[40px] text-chrome">{result.spent.formatted}</div>
            <p className="nums mt-2 text-[15px] text-silver">
              spent on a {result.limit.formatted} budget. <span className="text-chrome">{result.over_limit.formatted} over.</span>
            </p>
            <ol className="nums mt-4 space-y-1 text-[13px] text-steel">
              {result.timeline.slice(0, 8).map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-14 shrink-0 text-right">{t.t_ms} ms</span>
                  <span>
                    {t.event}
                    {t.round ? ` ${t.round}` : ""}
                    {typeof t.room_seen === "number" ? `, saw ${units(t.room_seen)} of room` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="glass-inset pt-5">
            <div className="text-[14px] text-steel">With a tab</div>
            <div className="figure chrome-text mt-2 text-[40px]">{tab ? tab.spent.formatted : money(0, profile).formatted}</div>
            <p className="nums mt-2 text-[15px] text-silver">
              {tab ? `spent on a ${tab.limit.formatted} limit. ` : "No tab is open yet. "}
              <span className="text-chrome">{money(0, profile).formatted} over, by construction.</span>
            </p>
            <p className="mt-4 text-[13px] leading-relaxed text-steel">
              Both rounds saw the same room because neither had reserved anything yet. A tab reserves a round&rsquo;s full cost before it starts, so the second round is refused instead of overdrawing.
            </p>
          </div>
        </div>
      )}
    </Panel>
  );
}
