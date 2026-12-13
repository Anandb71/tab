"use client";

import { useState } from "react";
import { Backdrop } from "./Backdrop";
import { Gauge } from "./Gauge";
import { LiquidGlass } from "./LiquidGlass";
import { BuyPack, CutOff, OpenTab, OrderRounds, Settling, TheCheck, Welcome } from "./Stages";
import { Facts, Out, Panel, Pill, Spinner, useTween } from "./ui";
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
      <Backdrop />

      <div className="relative mx-auto max-w-[1880px] px-4 pb-24 sm:px-8 xl:px-14 2xl:px-20">
        <Header ctl={ctl} step={STEP_OF[stage]} profile={profile} preview={preview} />

        {!ctl.ready && (
          <div className="flex h-[50vh] items-center justify-center text-steel">
            <Spinner />
          </div>
        )}

        {ctl.ready && ctl.unreachable && <Unreachable message={ctl.unreachable} />}

        {ctl.ready && !ctl.unreachable && config && (
          <main className="mt-10 grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] 2xl:mt-14 2xl:grid-cols-[minmax(0,1fr)_460px] 2xl:gap-x-20">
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
                {stage === "check" && state && profile && (
                  <TheCheck tab={state.history[0]} profile={profile} unitLabel={config.job.unit_label} preview={preview} onNext={() => setSeenCheck(state.history[0].id)} />
                )}
                {tab && profile && <TabHero tab={tab} profile={profile} config={config} ctl={ctl} stage={stage} onBuyPack={() => ctl.topup()} />}
              </Panel>

              {tab && tab.rounds.length > 0 && <Rounds tab={tab} unitLabel={config.job.unit_label} />}
              {state && profile && <Compare config={config} profile={profile} ctl={ctl} tab={tab ?? state.history[0] ?? null} />}
            </div>

            <aside className="max-lg:border-t max-lg:border-white/8 lg:border-l lg:border-white/8 lg:pl-10 2xl:pl-14" aria-label="Account">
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
      <LiquidGlass className="flex h-14 items-center justify-between gap-4 pl-6 pr-2.5 sm:pl-7">
        <div className="flex min-w-0 items-center gap-7">
          <span className="text-[15px] font-semibold tracking-[0.18em] text-chrome">SOLISTAIR</span>
          <ol className="hidden items-center gap-1 md:flex" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-medium transition ${i === step ? "bg-white/12 text-chrome" : i < step ? "text-silver" : "text-steel"}`}>
                <span className={`nums flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] font-semibold ${i < step ? "bg-chrome text-black" : i === step ? "text-chrome shadow-[inset_0_0_0_1.5px_#f5f5f7]" : "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.28)]"}`}>
                  {i < step ? "✓" : i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {profile && (
            <span className="hidden min-w-0 text-right leading-tight sm:block">
              <span className="block truncate text-[13px] font-medium text-chrome">{profile.buyer_name}</span>
              <span className="block truncate text-[12px] text-steel">
                {profile.city}, {profile.currency.toUpperCase()}
              </span>
            </span>
          )}
          {ctl.mode && <Pill tone={preview ? "outline" : "quiet"}>{preview ? "Preview data" : "Stripe sandbox"}</Pill>}
          {profile && (
            <button type="button" className="btn btn-glass !min-h-9 !px-4 text-[13px]" onClick={ctl.startOver}>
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
      <h1 className="title text-[30px] text-chrome">The API isn&rsquo;t answering</h1>
      <p className="mt-3 text-[17px] text-silver">{message}</p>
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
          Use preview data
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
  const running = tab.rounds.filter((r) => r.state === "running" || r.state === "queued");

  const status =
    stage === "settling" ? { text: "Settling", tone: "quiet" as const, live: true }
    : stage === "cut_off" ? { text: "Cut off", tone: "bright" as const, live: false }
    : stage === "pouring" ? { text: "Pouring", tone: "quiet" as const, live: true }
    : { text: "Open", tone: "quiet" as const, live: false };

  return (
    <div>
      <div className="2xl:grid 2xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] 2xl:items-end 2xl:gap-16">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={status.tone} live={status.live}>{status.text}</Pill>
            {tab.last_call && <Pill tone="outline">Last call</Pill>}
            <h1 className="ml-1 text-[14px] text-steel">{tab.label}</h1>
          </div>
          <div className="figure mt-6 text-[64px] text-chrome sm:text-[96px] 2xl:text-[112px]">{money(Math.round(poured), profile).formatted}</div>
          <div className="nums mt-3 text-[15px] text-steel">
            of a <span className="text-chrome">{tab.limit.formatted}</span> limit
          </div>
        </div>

        <div className="mt-8 2xl:mt-0">
          <Gauge tab={tab} profile={profile} unitLabel={config.job.unit_label} />
        </div>
      </div>

      <div className="row-rule mt-9 pt-8">
        {stage === "order" && <OrderRounds tab={tab} config={config} profile={profile} ctl={ctl} />}
        {stage === "pouring" && (
          <p className="nums text-[15px] text-steel" aria-live="polite">
            {running.map((r) => r.label).join(" and ")} in progress, metered at {profile.unit_price.formatted} per {config.job.unit_label}.
          </p>
        )}
        {stage === "cut_off" && <CutOff tab={tab} profile={profile} ctl={ctl} onBuyPack={onBuyPack} approveUrl={approveUrl} />}
        {stage === "settling" && <Settling tab={tab} />}
        {stage === "ready" && (
          <div className="rise grid gap-10 md:grid-cols-2">
            <div>
              <h2 className="title text-[26px] text-chrome">All rounds done</h2>
              <Facts
                className="mt-4 max-w-sm"
                rows={[
                  ["To settle on Stripe", tab.spent.formatted],
                  ["To release", tab.room.formatted],
                ]}
              />
              <button type="button" className="btn btn-chrome mt-6" disabled={ctl.busy !== null} onClick={() => ctl.close()}>
                {ctl.busy === "close" && <Spinner />}
                Close out
              </button>
            </div>
            <OrderRounds tab={tab} config={config} profile={profile} ctl={ctl} compact />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rounds
// ---------------------------------------------------------------------------

const ROUND_WORD: Record<Round["state"], string> = { running: "Pouring", done: "Done", cut_off: "Cut off", queued: "Resuming" };

function Rounds({ tab, unitLabel }: { tab: Tab; unitLabel: string }) {
  return (
    <Panel label="Rounds">
      <h2 className="title text-[20px] text-chrome">Rounds</h2>
      <ul className="mt-4">
        {tab.rounds.map((r) => {
          const ratio = r.max.units ? r.done.units / r.max.units : 0;
          const latest = r.sample[r.sample.length - 1];
          return (
            <li key={r.key} className="row-rule py-4 first:border-t-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <div className="flex items-baseline gap-3">
                  <span className="text-[16px] font-semibold tracking-[-0.02em] text-chrome">{r.label}</span>
                  <span className={`text-[13px] ${r.state === "cut_off" ? "text-chrome" : "text-steel"}`}>{ROUND_WORD[r.state]}</span>
                </div>
                <div className="nums text-[14px] text-steel">
                  {units(r.done.units)} of {units(r.max.units)} {unitLabel}s
                  <span className="ml-4 text-chrome">{r.state === "cut_off" ? `${r.max.formatted} not reserved` : r.done.formatted}</span>
                </div>
              </div>
              <div className={`mt-3 h-1 overflow-hidden rounded-full ${r.state === "cut_off" ? "refused-fill" : "bg-white/8"}`}>
                <div className="h-full rounded-full bg-chrome transition-[width] duration-300 ease-linear" style={{ width: `${ratio * 100}%` }} />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-[13px] text-steel">
                {latest ? (
                  <p className="min-w-0 truncate">
                    <span className="mono">{latest.sku}</span>
                    <span className="mx-2">{latest.source}</span>
                    <span className="text-silver">{latest.output}</span>
                  </p>
                ) : (
                  <span>{r.state === "cut_off" ? "Not started. Nothing spent." : ""}</span>
                )}
                <span className="flex shrink-0 gap-x-4">
                  {r.simulated && r.starts > 0 && <span>Simulated workload</span>}
                  {r.stripe_meter_event && <span>Metered on Stripe <span className="mono">{clock(r.stripe_meter_event.sent_at)}</span></span>}
                </span>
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
  return (
    <Panel label="Balance">
      <h2 className="label">Available to authorize</h2>
      <div className="figure mt-2 text-[40px] text-chrome">{money(Math.round(available), profile).formatted}</div>
      <Facts
        className="mt-5"
        rows={[
          ["Prepaid", b.funded.formatted],
          ["Held by the open tab", b.held.formatted],
          ["Spent on finished work", b.spent.formatted],
          ["Card payments", String(b.payments)],
        ]}
      />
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
  const grant = state.funding[0]?.credit_grant;
  const rows = (
    [
      ["Customer", state.stripe.customer, state.stripe.customer_url],
      ["Credit grant", grant, undefined],
      ["Meter", state.stripe.meter, state.stripe.meter_url],
      ["Subscription", tab?.stripe.subscription, tab?.stripe.subscription_url],
      ["Invoice", tab?.check?.stripe_invoice?.id, tab?.check?.stripe_invoice?.dashboard_url],
    ] as [string, string | undefined, string | undefined][]
  ).filter((r) => r[1]);
  return (
    <Panel label="On Stripe">
      <div className="flex items-baseline justify-between">
        <h2 className="title text-[17px] text-chrome">On Stripe</h2>
        <span className="label">{preview ? "Preview ids" : "Sandbox"}</span>
      </div>
      <dl className="facts mt-3">
        {rows.map(([name, id, href]) => (
          <div key={name}>
            <dt className="shrink-0">{name}</dt>
            <dd className="truncate">
              <Out href={href || undefined}>{id}</Out>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

const SOURCE_WORD: Record<FeedEvent["source"], string> = { tab: "Ledger", stripe: "Stripe", webhook: "Webhook" };

function SourceMark({ source }: { source: FeedEvent["source"] }) {
  // Three shapes, no color: filled for the ledger, ring for a Stripe call, diamond for a webhook.
  if (source === "tab") return <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full bg-chrome" />;
  if (source === "stripe") return <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_#f5f5f7]" />;
  return <span className="mt-[6px] h-[7px] w-[7px] shrink-0 rotate-45 bg-silver" />;
}

function Feed({ feed }: { feed: FeedEvent[] }) {
  return (
    <Panel label="Activity">
      <div className="flex items-baseline justify-between">
        <h2 className="title text-[17px] text-chrome">Activity</h2>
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
        <p className="label mt-4">No events yet.</p>
      ) : (
        <ol className="no-scrollbar mt-4 max-h-[460px] space-y-3 overflow-y-auto">
          {feed.map((e) => (
            <li key={e.id} className="flex gap-3">
              <SourceMark source={e.source} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[13px] leading-snug text-silver">
                  <span className="sr-only">{SOURCE_WORD[e.source]}: </span>
                  {e.message}
                </p>
                <p className="mono mt-1 text-[11px] text-steel">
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
    ["Pack", "Prepaid once through Stripe Checkout, in the buyer’s currency."],
    ["Tab", "A spending limit for one job, held against the prepaid balance."],
    ["Rounds", `Each round reserves its full cost first, then is metered by the ${unitLabel}. A round that does not fit is cut off before it starts.`],
    ["Check", "On close, Stripe invoices what was used from the credits. The rest is released."],
  ];
  return (
    <Panel label="How a tab works">
      <h2 className="title text-[17px] text-chrome">How a tab works</h2>
      <ol className="mt-4">
        {steps.map(([name, text], i) => (
          <li key={name} className="row-rule flex gap-4 py-4 first:border-t-0">
            <span className="nums w-4 shrink-0 text-[13px] text-steel">{i + 1}</span>
            <div>
              <div className="text-[14px] font-semibold text-chrome">{name}</div>
              <p className="mt-1 text-[13px] leading-snug text-steel">{text}</p>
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="title text-[20px] text-chrome">Without a tab</h2>
          <p className="nums mt-1.5 text-[14px] text-steel">
            {labels.join(" and ")} at the same moment, {money(limitUnits, profile).formatted} budget, balance checked before spending. Simulated: no ledger, no Stripe.
          </p>
        </div>
        <button type="button" className="btn btn-glass" disabled={ctl.busy !== null} onClick={async () => setResult(await ctl.naive(limitUnits, rounds))}>
          {ctl.busy === "naive" && <Spinner />}
          {result ? "Run again" : "Run comparison"}
        </button>
      </div>

      {result && (
        <div className="rise mt-7 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          <div>
            <div className="label">Check, then spend</div>
            <div className="figure mt-2 text-[40px] text-chrome">{result.spent.formatted}</div>
            <Facts
              className="mt-4"
              rows={[
                ["Budget", result.limit.formatted],
                ["Over budget", result.over_limit.formatted],
              ]}
            />
            <ol className="mono mt-4 space-y-1 text-[12px] text-steel">
              {result.timeline.slice(0, 8).map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-16 shrink-0 text-right">{t.t_ms} ms</span>
                  <span>
                    {t.event}
                    {t.round ? ` ${t.round}` : ""}
                    {typeof t.room_seen === "number" ? `, room ${units(t.room_seen)}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="label">With a tab</div>
            <div className="figure mt-2 text-[40px] text-chrome">{tab ? tab.spent.formatted : money(0, profile).formatted}</div>
            <Facts
              className="mt-4"
              rows={[
                ["Limit", tab ? tab.limit.formatted : "No tab yet"],
                ["Over limit", money(0, profile).formatted],
              ]}
            />
            <p className="label mt-4 max-w-[44ch]">Both rounds read the same room before either had reserved it. A tab reserves first, so the second round is refused.</p>
          </div>
        </div>
      )}
    </Panel>
  );
}
