"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CopyText, Facts, Out, Spinner } from "./ui";
import type { TabConfig } from "@/lib/contract";
import { clock, money, plural, units } from "@/lib/money";
import type { AccountState, BuyerProfile, ProfileId, Round, Tab } from "@/lib/types";
import type { AccountController } from "@/lib/useAccount";

function Busy({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <>
      {on && <Spinner />}
      {children}
    </>
  );
}

const H1 = "title text-[32px] text-chrome sm:text-[40px] 2xl:text-[48px]";
const H2 = "title text-[24px] text-chrome sm:text-[28px] 2xl:text-[32px]";
const TH = "py-2.5 text-left text-[12px] font-normal text-steel";
const TD = "nums py-3 text-[14px] text-silver";

const ROUND_STATE: Record<Round["state"], string> = { running: "Running", done: "Done", cut_off: "Cut off", queued: "Queued" };

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// 0. No buyer yet
// ---------------------------------------------------------------------------

export function Welcome({ config, ctl }: { config: TabConfig; ctl: AccountController }) {
  const [picked, setPicked] = useState<ProfileId>(config.defaults.profile);
  const profile = config.profiles.find((p) => p.id === picked) ?? config.profiles[0];

  return (
    <div className="rise">
      <h1 className="title max-w-[18ch] text-balance text-[36px] text-chrome sm:text-[52px] xl:text-[64px] 2xl:text-[80px]">Don&rsquo;t give your agent a credit card. Open it a tab.</h1>
      <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-steel 2xl:text-[19px]">
        {config.seller.name}, {config.seller.city}. {config.seller.service}.
      </p>

      <fieldset className="mt-12">
        <legend className="label">Buyer</legend>
        <div className="mt-3 grid gap-x-10 gap-y-6 sm:grid-cols-3 2xl:gap-x-16">
          {config.profiles.map((p) => {
            const on = p.id === picked;
            return (
              <label key={p.id} className={`block cursor-pointer border-t-2 pt-4 transition ${on ? "border-chrome" : "border-white/12 opacity-60 hover:opacity-100"}`}>
                <input type="radio" name="profile" className="sr-only" checked={on} onChange={() => setPicked(p.id)} />
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[17px] font-semibold tracking-[-0.02em] text-chrome">{p.buyer_name}</span>
                  <span className="mono text-[12px] text-steel">{p.currency.toUpperCase()}</span>
                </span>
                <span className="mt-0.5 block text-[14px] text-steel">{p.city === p.country_name ? p.city : `${p.city}, ${p.country_name}`}</span>
                <Facts
                  className="mt-4"
                  rows={[
                    [`Per ${config.job.unit_label}`, <span className="nums">{p.unit_price.formatted}</span>],
                    [`Pack of ${units(p.pack.units)}`, <span className="nums">{p.pack.formatted}</span>],
                  ]}
                />
              </label>
            );
          })}
        </div>
      </fieldset>

      <button type="button" className="btn btn-chrome mt-10 min-h-11" disabled={ctl.busy !== null} onClick={() => ctl.createAccount(profile.id)}>
        <Busy on={ctl.busy === "create"}>Continue as {profile.buyer_name}</Busy>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Buy a pack
// ---------------------------------------------------------------------------

export function BuyPack({ profile, config, ctl, preview }: { profile: BuyerProfile; config: TabConfig; ctl: AccountController; preview: boolean }) {
  return (
    <div className="rise max-w-xl">
      <h1 className={H1}>Buy a pack</h1>
      <div className="figure mt-6 text-[44px] text-chrome sm:text-[56px]">{profile.pack.formatted}</div>
      <Facts
        className="mt-6"
        rows={[
          ["Pack", plural(profile.pack.units, config.job.unit_label)],
          ["Rate", `${profile.unit_price.formatted} per ${config.job.unit_label}`],
          ["Currency", profile.currency.toUpperCase()],
          ["Paid through", preview ? "Preview, no charge" : "Stripe Checkout"],
        ]}
      />

      {!preview && (
        <div className="mt-6">
          <p className="label">Sandbox test card, any future expiry and CVC</p>
          <div className="mt-2">
            <CopyText text={profile.test_card} label="test card number" />
          </div>
        </div>
      )}

      <button type="button" className="btn btn-chrome mt-8 min-h-11" disabled={ctl.busy !== null} onClick={() => ctl.topup()}>
        <Busy on={ctl.busy === "topup"}>{preview ? `Credit ${profile.pack.formatted}` : `Pay ${profile.pack.formatted}`}</Busy>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Open a tab
// ---------------------------------------------------------------------------

export function OpenTab({ state, config, ctl }: { state: AccountState; config: TabConfig; ctl: AccountController }) {
  const profile = state.account.profile;
  const max = state.balance.available.units;
  const step = 100;
  const [limit, setLimit] = useState(Math.min(config.defaults.limit_units, max));
  useEffect(() => setLimit((l) => Math.min(Math.max(step, l), Math.max(step, max))), [max]);
  const lastFunding = state.funding[state.funding.length - 1];

  return (
    <div className="rise grid gap-x-16 gap-y-10 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <h1 className={H1}>Open a tab</h1>
        <p className="label mt-3">Spending limit for {config.job.title}</p>

        <div className="well mt-6 inline-flex items-center gap-1 p-1.5">
          <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Lower the limit by ${step}`} disabled={limit - step < step} onClick={() => setLimit((l) => l - step)}>
            &minus;
          </button>
          <div className="min-w-[10rem] px-3 text-center" aria-live="polite">
            <div className="figure text-[30px] text-chrome">{money(limit, profile).formatted}</div>
          </div>
          <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Raise the limit by ${step}`} disabled={limit + step > max} onClick={() => setLimit((l) => l + step)}>
            +
          </button>
        </div>

        <div>
          <button type="button" className="btn btn-chrome mt-8 min-h-11" disabled={ctl.busy !== null || limit > max} onClick={() => ctl.openTab(limit, config.job.title)}>
            <Busy on={ctl.busy === "open"}>Open tab at {money(limit, profile).formatted}</Busy>
          </button>
        </div>
      </div>

      <Facts
        className="max-w-xl self-start"
        rows={[
          ["Covers", plural(limit, config.job.unit_label)],
          ["Last call at 80%", money(Math.round(limit * 0.8), profile).formatted],
          ["Prepaid, available", state.balance.available.formatted],
          ["Left outside this tab", money(Math.max(0, max - limit), profile).formatted],
          ["Funded to date", state.balance.funded.formatted],
          ...(lastFunding ? ([["Last credit grant", <Out key="g">{lastFunding.credit_grant}</Out>]] as [string, React.ReactNode][]) : []),
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Order rounds
// ---------------------------------------------------------------------------

export function OrderRounds({ tab, config, profile, ctl, compact = false }: { tab: Tab; config: TabConfig; profile: BuyerProfile; ctl: AccountController; compact?: boolean }) {
  const byKey = useMemo(() => new Map(tab.rounds.map((r) => [r.key, r])), [tab.rounds]);
  const [picked, setPicked] = useState<string[]>(() => (compact ? [] : config.defaults.rounds.filter((k) => !byKey.has(k))));
  const chosen = config.job.rounds.filter((r) => picked.includes(r.key) && !byKey.has(r.key));
  const totalUnits = chosen.reduce((n, r) => n + r.units, 0);
  const room = tab.room.units;
  const over = totalUnits - room;

  // Rounds start in order while they fit; the first that does not is cut off before it starts.
  const fate = new Map<string, boolean>();
  let left = room;
  let blocked = false;
  for (const r of chosen) {
    const fits = !blocked && r.units <= left;
    if (fits) left -= r.units;
    else blocked = true;
    fate.set(r.key, fits);
  }
  const starts = chosen.filter((r) => fate.get(r.key));
  const stops = chosen.filter((r) => !fate.get(r.key));
  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));
  const unit = config.job.unit_label;

  return (
    <div className={compact ? "" : "rise"}>
      {compact ? <div className="label">Order more on this tab</div> : <h2 className={H2}>Order rounds</h2>}
      {!compact && (
        <p className="nums mt-2 text-[14px] text-steel">
          One language per round, {profile.unit_price.formatted} per {unit}. Each round is reserved in full before it starts.
        </p>
      )}

      <table className="mt-5 w-full border-collapse">
        <thead>
          <tr className="border-b border-white/12">
            <th className={`${TH} w-8`}>
              <span className="sr-only">Select</span>
            </th>
            <th className={TH}>Language</th>
            <th className={`${TH} text-right`}>{cap(unit)}s</th>
            {!compact && <th className={`${TH} text-right max-sm:hidden`}>Rate</th>}
            <th className={`${TH} text-right`}>Cost</th>
            <th className={`${TH} pl-4 text-right`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {config.job.rounds.map((r) => {
            const existing = byKey.get(r.key);
            const on = picked.includes(r.key) && !existing;
            const status = existing ? ROUND_STATE[existing.state] : on ? (fate.get(r.key) ? "Starts" : "Cut off") : "";
            return (
              <tr
                key={r.key}
                className={`border-b border-white/8 ${existing ? "opacity-50" : "cursor-pointer hover:bg-white/[0.03]"}`}
                onClick={existing ? undefined : () => toggle(r.key)}
              >
                <td className="py-1">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-white"
                    aria-label={`Order ${r.label}`}
                    checked={on || !!existing}
                    disabled={!!existing}
                    onChange={() => toggle(r.key)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </td>
                <td className="min-h-11 py-3 text-[14px] text-chrome">{r.label}</td>
                <td className={`${TD} text-right`}>{units(r.units)}</td>
                {!compact && <td className={`${TD} text-right text-steel max-sm:hidden`}>{profile.unit_price.formatted}</td>}
                <td className={`${TD} text-right text-chrome`}>{money(r.units, profile).formatted}</td>
                <td className={`py-3 pl-4 text-right text-[12px] ${status === "Cut off" ? "text-chrome" : "text-steel"}`}>{status}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <dl className="facts mt-4">
        <div>
          <dt>Selected</dt>
          <dd className="nums">
            {plural(chosen.length, "round")}, {money(totalUnits, profile).formatted}
          </dd>
        </div>
        <div>
          <dt>Room under the limit</dt>
          <dd className="nums">{tab.room.formatted}</dd>
        </div>
        <div>
          <dt>{over > 0 ? "Over by" : "Room after"}</dt>
          <dd className="nums">{money(Math.abs(over), profile).formatted}</dd>
        </div>
      </dl>

      {stops.length > 0 && (
        <p className="mt-3 text-[13px] text-steel">
          {starts.length ? `${starts.map((r) => r.label).join(", ")} start${starts.length === 1 ? "s" : ""}. ` : ""}
          {stops.map((r) => r.label).join(", ")} will be cut off and wait for your approval, with nothing spent on {stops.length === 1 ? "it" : "them"}.
        </p>
      )}

      <button
        type="button"
        className={`btn mt-5 min-h-11 ${compact ? "btn-glass" : "btn-chrome"}`}
        disabled={ctl.busy !== null || chosen.length === 0}
        onClick={() => ctl.run(chosen.map((r) => r.key)).then(() => setPicked([]))}
      >
        <Busy on={ctl.busy === "run"}>{chosen.length === 0 ? "Select a round" : `Order ${plural(chosen.length, "round")}, ${money(totalUnits, profile).formatted}`}</Busy>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Cut off: the buyer's decision
// ---------------------------------------------------------------------------

export function CutOff({ tab, profile, ctl, onBuyPack, approveUrl }: { tab: Tab; profile: BuyerProfile; ctl: AccountController; onBuyPack: () => void; approveUrl: string }) {
  const c = tab.cut_off;
  if (!c) return null;
  const needsPayment = c.payment_needed.units > 0;
  const name = c.round_label.replace(/, ([^,]*)$/, " and $1");

  return (
    <div className="rise grid gap-x-12 gap-y-8 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className={H2}>
            {name} {c.round_label.includes(",") ? "are" : "is"} cut off
          </h2>
          <span className="mono text-[12px] text-steel">tab v{tab.version}</span>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-4 border-y border-white/12 py-4">
          {[
            ["Needs", c.needed.formatted],
            ["Room left", c.room.formatted],
            ["Short by", money(Math.max(0, c.needed.units - c.room.units), profile).formatted],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[12px] text-steel">{k}</dt>
              <dd className="figure mt-1 truncate text-[20px] text-chrome sm:text-[26px]">{v}</dd>
            </div>
          ))}
        </dl>

        {needsPayment ? (
          <>
            <Facts
              className="mt-4"
              rows={[
                ["Prepaid outside this tab", c.available_outside_tab.formatted],
                ["Balance short by", c.payment_needed.formatted],
              ]}
            />
            <button type="button" className="btn btn-chrome mt-6 min-h-11" disabled={ctl.busy !== null} onClick={onBuyPack}>
              <Busy on={ctl.busy === "topup"}>Buy a pack</Busy>
            </button>
          </>
        ) : (
          <>
            <table className="mt-4 w-full border-collapse">
              <thead>
                <tr className="border-b border-white/12">
                  <th className={TH}>Choice</th>
                  <th className={`${TH} text-right`}>New limit</th>
                  <th className={`${TH} text-right max-sm:hidden`}>Room after</th>
                  <th className={`${TH} text-right`}>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {c.options.map((o, i) => (
                  <tr key={o.id} className="border-b border-white/8">
                    <td className="py-3 text-[14px] text-chrome">{o.id === "buffer" ? "With headroom" : "Exact"}</td>
                    <td className={`${TD} text-right text-chrome`}>{o.limit.formatted}</td>
                    <td className={`${TD} text-right max-sm:hidden`}>{money(Math.max(0, o.limit.units - (tab.limit.units - c.room.units) - c.needed.units), profile).formatted}</td>
                    <td className="py-2 pl-3 text-right">
                      <button type="button" className={`btn min-h-11 ${i === 0 ? "btn-chrome" : "btn-glass"}`} disabled={ctl.busy !== null} onClick={() => ctl.approve({ option: o.id, version: tab.version })}>
                        <Busy on={ctl.busy === "approve" && i === 0}>Approve</Busy>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="nums mt-3 text-[13px] text-steel">
              Current limit {tab.limit.formatted}. No card is charged: approval draws on {c.available_outside_tab.formatted} already prepaid.
            </p>
          </>
        )}
      </div>

      <div className="flex items-center gap-4 self-start md:flex-col md:items-start">
        <div className="rounded-lg bg-black p-2.5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)]">
          <QRCodeSVG value={approveUrl} size={112} bgColor="#000000" fgColor="#f5f5f7" level="M" />
        </div>
        <p className="label max-w-[18ch]">
          Approve on a phone.{" "}
          <a className="link" href={approveUrl} target="_blank" rel="noreferrer">
            Open page
          </a>
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Close out, settling, the check
// ---------------------------------------------------------------------------

// Measured against the live sandbox: close to settled takes 64 to 95 seconds.
const SETTLE_SECONDS = 70;

export function Settling({ tab }: { tab: Tab }) {
  const check = tab.check;
  const seen = check?.stripe_units_seen ?? 0;
  const used = check?.used.units ?? tab.spent.units;
  const since = tab.closed_at ? new Date(tab.closed_at).getTime() : NaN;
  const [startedAt] = useState(() => (Number.isFinite(since) ? since : Date.now()));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Math.round((now - startedAt) / 1000));
  // Stripe reports its count late and often all at once, so time carries the bar until it does.
  const progress = Math.max(used ? seen / used : 0, Math.min(0.94, elapsed / SETTLE_SECONDS));

  return (
    <div className="rise max-w-xl" aria-live="polite">
      <h2 className={H2}>Settling on Stripe</h2>
      <div className="mt-5 h-1.5 overflow-hidden rounded-[3px] bg-white/[0.08]">
        <div className="h-full bg-chrome transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      </div>
      <Facts
        className="mt-5"
        rows={[
          ["Used", check?.used.formatted ?? tab.spent.formatted],
          ["Released to balance", check?.released.formatted ?? tab.room.formatted],
          ["Counted by Stripe meter", <span className="nums">{`${units(seen)} of ${units(used)}`}</span>],
          ["Elapsed", <span className="nums">{`${elapsed} s of about ${SETTLE_SECONDS} s`}</span>],
          ...(tab.closed_at ? ([["Closed", clock(tab.closed_at)]] as [string, React.ReactNode][]) : []),
        ]}
      />
      <p className="label mt-3">Stripe&rsquo;s meter aggregates usage about a minute behind the work.</p>
    </div>
  );
}

export function TheCheck({ tab, profile, unitLabel, onNext, preview }: { tab: Tab; profile: BuyerProfile; unitLabel: string; onNext: () => void; preview: boolean }) {
  const c = tab.check;
  if (!c) return null;
  const lines = tab.rounds.filter((r) => r.done.units > 0);
  const invoice = c.stripe_invoice;
  const unit = cap(unitLabel);

  return (
    <div className="rise grid min-w-0 grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 [&_dd]:min-w-0 [&_dd]:break-all">
        <h1 className={H1}>The check</h1>
        <div className="figure mt-6 text-[56px] text-chrome sm:text-[80px] 2xl:text-[96px]">{c.used.formatted}</div>
        <div className="nums mt-2 text-[15px] text-steel">
          of a {tab.limit.formatted} limit &middot; {c.amount_due ? `${c.amount_due.formatted} due by card` : "settling"}
        </div>

        <Facts
          className="mt-8 max-w-md"
          rows={[
            ["Job", tab.label],
            ["Opened", clock(tab.opened_at)],
            ...(tab.closed_at ? ([["Closed", clock(tab.closed_at)]] as [string, React.ReactNode][]) : []),
            ...(c.settled_at ? ([["Settled", clock(c.settled_at)]] as [string, React.ReactNode][]) : []),
            ["Limit raises", tab.approvals.length ? tab.approvals.map((a) => `${a.from.formatted} to ${a.to.formatted}`).join(", ") : "None"],
            ["Invoice", invoice ? <Out key="i" href={invoice.dashboard_url || invoice.hosted_url || undefined}>{invoice.id}</Out> : preview ? "Preview, none" : "None"],
            ...(invoice ? ([["Invoice status", cap(invoice.status)]] as [string, React.ReactNode][]) : []),
          ]}
        />

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-chrome min-h-11" onClick={onNext}>
            Open another tab
          </button>
          {invoice?.hosted_url && (
            <a className="btn btn-glass min-h-11" href={invoice.hosted_url} target="_blank" rel="noreferrer">
              Hosted invoice
            </a>
          )}
          {invoice?.pdf_url && (
            <a className="btn btn-glass min-h-11" href={invoice.pdf_url} target="_blank" rel="noreferrer">
              PDF
            </a>
          )}
        </div>
        {c.status === "failed" && <p className="mt-5 text-[14px] text-chrome">Settlement failed: {c.error ?? "Stripe did not finalize the invoice."}</p>}
      </div>

      <div className="min-w-0 self-start">
        <div className="label">Receipt</div>
        <table className="mt-3 w-full border-collapse">
          <thead>
            <tr className="border-b border-white/12">
              <th className={TH}>Round</th>
              <th className={`${TH} text-right`}>{unit}s</th>
              <th className={`${TH} text-right max-sm:hidden`}>Rate</th>
              <th className={`${TH} text-right max-sm:hidden`}>Finished</th>
              <th className={`${TH} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && (
              <tr className="border-b border-white/8">
                <td colSpan={5} className="py-3 text-[14px] text-steel">
                  No rounds ran
                </td>
              </tr>
            )}
            {lines.map((r) => (
              <tr key={r.key} className="border-b border-white/8">
                <td className="py-3 text-[14px] text-chrome">{r.label}</td>
                <td className={`${TD} text-right`}>{units(r.done.units)}</td>
                <td className={`${TD} text-right text-steel max-sm:hidden`}>{profile.unit_price.formatted}</td>
                <td className={`${TD} text-right text-steel max-sm:hidden`}>{r.completed_at ? clock(r.completed_at) : ""}</td>
                <td className={`${TD} text-right text-chrome`}>{money(r.done.units, profile).formatted}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-2">
          {(
            [
              ["Subtotal used", `${units(c.used.units)} ${unitLabel}s`, c.used.formatted, false],
              ["Prepaid credits applied", "", c.credits_applied ? `−${c.credits_applied.formatted}` : "Pending", false],
              ["Due by card", "", c.amount_due?.formatted ?? "Pending", true],
              ["Released to balance", "", c.released.formatted, false],
            ] as [string, string, string, boolean][]
          ).map(([k, sub, v, strong]) => (
            <div key={k} className={`flex items-baseline justify-between gap-4 py-2.5 ${strong ? "border-y border-white/20" : ""}`}>
              <dt className={`text-[14px] ${strong ? "font-medium text-chrome" : "text-steel"}`}>
                {k}
                {sub && <span className="nums ml-2 text-[12px] text-steel">{sub}</span>}
              </dt>
              <dd className={`nums text-right ${strong ? "text-[18px] font-medium text-chrome" : "text-[14px] text-silver"}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
