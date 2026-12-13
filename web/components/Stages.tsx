"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CopyText, Facts, Out, Spinner } from "./ui";
import type { TabConfig } from "@/lib/contract";
import { clock, money, plural, units } from "@/lib/money";
import type { AccountState, BuyerProfile, ProfileId, Tab } from "@/lib/types";
import type { AccountController } from "@/lib/useAccount";

function Busy({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <>
      {on && <Spinner />}
      {children}
    </>
  );
}

// ---------------------------------------------------------------------------
// 0. No buyer yet
// ---------------------------------------------------------------------------

export function Welcome({ config, ctl }: { config: TabConfig; ctl: AccountController }) {
  const [picked, setPicked] = useState<ProfileId>(config.defaults.profile);
  const profile = config.profiles.find((p) => p.id === picked) ?? config.profiles[0];

  return (
    <div className="rise">
      <h1 className="title max-w-[17ch] text-[40px] text-chrome sm:text-[56px] 2xl:text-[72px]">Don&rsquo;t give your agent a credit card. Open it a tab.</h1>
      <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-steel">
        {config.seller.name}, {config.seller.city}. {config.seller.service}.
      </p>

      <fieldset className="mt-10 2xl:mt-14">
        <legend className="label">Buyer</legend>
        <div className="mt-3 grid gap-x-10 gap-y-8 sm:grid-cols-3">
          {config.profiles.map((p) => {
            const on = p.id === picked;
            return (
              <label key={p.id} className={`block cursor-pointer border-t pt-4 transition ${on ? "border-chrome" : "border-white/12 opacity-55 hover:opacity-100"}`}>
                <input type="radio" name="profile" className="sr-only" checked={on} onChange={() => setPicked(p.id)} />
                <span className="block text-[17px] font-semibold leading-snug tracking-[-0.02em] text-chrome">{p.buyer_name}</span>
                <span className="mt-0.5 block text-[14px] text-steel">{p.city === p.country_name ? p.city : `${p.city}, ${p.country_name}`}</span>
                <Facts
                  className="mt-4"
                  rows={[
                    ["Rate", `${p.unit_price.formatted} per ${config.job.unit_label}`],
                    ["Pack", `${units(p.pack.units)} for ${p.pack.formatted}`],
                    ["Currency", p.currency.toUpperCase()],
                  ]}
                />
              </label>
            );
          })}
        </div>
      </fieldset>

      <button type="button" className="btn btn-chrome mt-9" disabled={ctl.busy !== null} onClick={() => ctl.createAccount(profile.id)}>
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
    <div className="rise">
      <h1 className="title text-[34px] text-chrome sm:text-[44px]">Buy a pack</h1>
      <Facts
        className="mt-6 max-w-md"
        rows={[
          ["Pack", plural(profile.pack.units, config.job.unit_label)],
          ["Rate", `${profile.unit_price.formatted} per ${config.job.unit_label}`],
          ["Total", `${profile.pack.formatted} ${profile.currency.toUpperCase()}`],
          ["Paid through", preview ? "Preview, no charge" : "Stripe Checkout"],
        ]}
      />

      {!preview && (
        <div className="mt-7">
          <p className="label">Sandbox test card. Any future expiry, any CVC.</p>
          <div className="mt-2">
            <CopyText text={profile.test_card} label="test card number" />
          </div>
        </div>
      )}

      <button type="button" className="btn btn-chrome mt-8" disabled={ctl.busy !== null} onClick={() => ctl.topup()}>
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

  return (
    <div className="rise">
      <h1 className="title text-[34px] text-chrome sm:text-[44px]">Open a tab</h1>
      <p className="mt-3 text-[17px] text-steel">The most this job may spend.</p>

      <div className="well mt-7 inline-flex items-center gap-1 p-1.5">
        <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Lower the limit by ${step}`} disabled={limit - step < step} onClick={() => setLimit((l) => l - step)}>
          &minus;
        </button>
        <div className="min-w-[11rem] px-3 text-center" aria-live="polite">
          <div className="figure text-[30px] text-chrome">{money(limit, profile).formatted}</div>
        </div>
        <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Raise the limit by ${step}`} disabled={limit + step > max} onClick={() => setLimit((l) => l + step)}>
          +
        </button>
      </div>

      <Facts
        className="mt-6 max-w-md"
        rows={[
          ["Covers", plural(limit, config.job.unit_label)],
          ["Prepaid and available", state.balance.available.formatted],
          ["Left outside this tab", money(Math.max(0, max - limit), profile).formatted],
        ]}
      />

      <button type="button" className="btn btn-chrome mt-8" disabled={ctl.busy !== null || limit > max} onClick={() => ctl.openTab(limit, config.job.title)}>
        <Busy on={ctl.busy === "open"}>Open tab at {money(limit, profile).formatted}</Busy>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Order rounds
// ---------------------------------------------------------------------------

export function OrderRounds({ tab, config, profile, ctl, compact = false }: { tab: Tab; config: TabConfig; profile: BuyerProfile; ctl: AccountController; compact?: boolean }) {
  const ordered = useMemo(() => new Set(tab.rounds.map((r) => r.key)), [tab.rounds]);
  const [picked, setPicked] = useState<string[]>(() => (compact ? [] : config.defaults.rounds.filter((k) => !ordered.has(k))));
  const chosen = config.job.rounds.filter((r) => picked.includes(r.key) && !ordered.has(r.key));
  const totalUnits = chosen.reduce((n, r) => n + r.units, 0);
  const over = totalUnits - tab.room.units;

  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  return (
    <div className={compact ? "" : "rise"}>
      <div className="label">{compact ? "Order more on this tab" : "Rounds, one language each"}</div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Rounds to order">
        {config.job.rounds.map((r) => (
          <button key={r.key} type="button" className="chip" aria-pressed={picked.includes(r.key) && !ordered.has(r.key)} disabled={ordered.has(r.key)} onClick={() => toggle(r.key)}>
            {r.label}
            <span className="nums opacity-55">{ordered.has(r.key) ? "ordered" : money(r.units, profile).formatted}</span>
          </button>
        ))}
      </div>

      {chosen.length > 0 && (
        <Facts
          className="mt-5 max-w-md"
          rows={[
            ["Selected", `${plural(chosen.length, "round")}, ${units(totalUnits)} ${config.job.unit_label}s`],
            ["Cost if all run", money(totalUnits, profile).formatted],
            ["Room under the limit", tab.room.formatted],
            ...(over > 0 ? ([["Over by", money(over, profile).formatted]] as [string, string][]) : []),
          ]}
        />
      )}
      {over > 0 && <p className="label mt-3 max-w-md">A round that does not fit is cut off before it starts. Nothing is spent on it.</p>}

      <button type="button" className={`btn mt-6 ${compact ? "btn-glass" : "btn-chrome"}`} disabled={ctl.busy !== null || chosen.length === 0} onClick={() => ctl.run(chosen.map((r) => r.key)).then(() => setPicked([]))}>
        <Busy on={ctl.busy === "run"}>{chosen.length === 0 ? "Pick a round" : `Order ${chosen.length === 1 ? chosen[0].label : `${chosen.length} rounds`}`}</Busy>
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

  return (
    <div className="rise grid gap-10 md:grid-cols-[minmax(0,1fr)_auto]">
      <div>
        <h2 className="title text-[26px] text-chrome sm:text-[30px]">
          {c.round_label.replace(/, ([^,]*)$/, " and $1")} {c.round_label.includes(",") ? "are" : "is"} cut off
        </h2>
        <Facts
          className="mt-5 max-w-md"
          rows={[
            ["Round needs", c.needed.formatted],
            ["Room under the limit", c.room.formatted],
            ["Spent on this round", money(0, profile).formatted],
            ["Limit now", tab.limit.formatted],
            ["Limit required", c.min_limit.formatted],
            ...(needsPayment ? ([["Prepaid balance short by", c.payment_needed.formatted]] as [string, string][]) : []),
          ]}
        />

        {needsPayment ? (
          <button type="button" className="btn btn-chrome mt-6" disabled={ctl.busy !== null} onClick={onBuyPack}>
            <Busy on={ctl.busy === "topup"}>Buy a pack</Busy>
          </button>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap gap-3">
              {c.options.map((o, i) => (
                <button key={o.id} type="button" className={`btn ${i === 0 ? "btn-chrome" : "btn-glass"}`} disabled={ctl.busy !== null} onClick={() => ctl.approve({ option: o.id, version: tab.version })}>
                  <Busy on={ctl.busy === "approve" && i === 0}>{o.id === "buffer" ? `${o.limit.formatted} with headroom` : `Raise limit to ${o.limit.formatted}`}</Busy>
                </button>
              ))}
            </div>
            <p className="label mt-4">No card payment. {c.available_outside_tab.formatted} prepaid is available outside this tab.</p>
          </>
        )}
      </div>

      <div className="flex items-center gap-4 self-start md:flex-col md:items-start">
        <div className="rounded-xl bg-black p-2.5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)]">
          <QRCodeSVG value={approveUrl} size={112} bgColor="#000000" fgColor="#f5f5f7" level="M" />
        </div>
        <p className="label max-w-[18ch]">
          Approve on a phone.{" "}
          <a className="link" href={approveUrl} target="_blank" rel="noreferrer">
            Open approval page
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
    <div className="rise" aria-live="polite">
      <h2 className="title text-[26px] text-chrome sm:text-[30px]">Settling on Stripe</h2>
      <Facts
        className="mt-5 max-w-md"
        rows={[
          ["Used", check?.used.formatted ?? tab.spent.formatted],
          ["Released to balance", check?.released.formatted ?? tab.room.formatted],
          ["Counted by Stripe’s meter", `${units(seen)} of ${units(used)}`],
          ["Elapsed", `${elapsed} s of about ${SETTLE_SECONDS} s`],
        ]}
      />
      <div className="well mt-5 h-2 max-w-md overflow-hidden">
        <div className="h-full rounded-full bg-chrome transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      </div>
      <p className="label mt-3">Stripe&rsquo;s meter adds usage up about a minute behind the work.</p>
    </div>
  );
}

export function TheCheck({ tab, profile, unitLabel, onNext, preview }: { tab: Tab; profile: BuyerProfile; unitLabel: string; onNext: () => void; preview: boolean }) {
  const c = tab.check;
  if (!c) return null;
  const done = tab.rounds.filter((r) => r.state === "done");
  const invoice = c.stripe_invoice;
  const closed = c.settled_at ?? tab.closed_at;

  return (
    <div className="rise grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div>
        <h1 className="title text-[34px] text-chrome sm:text-[44px]">The check</h1>
        <div className="figure mt-8 text-[64px] text-chrome sm:text-[88px]">{c.used.formatted}</div>
        <div className="nums mt-3 text-[15px] text-steel">
          used of a {tab.limit.formatted} limit, {c.amount_due ? `${c.amount_due.formatted} due by card` : "settling"}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-chrome" onClick={onNext}>
            Open another tab
          </button>
          {invoice?.hosted_url && (
            <a className="btn btn-glass" href={invoice.hosted_url} target="_blank" rel="noreferrer">
              View invoice
            </a>
          )}
          {invoice?.pdf_url && (
            <a className="btn btn-glass" href={invoice.pdf_url} target="_blank" rel="noreferrer">
              PDF
            </a>
          )}
        </div>
        {c.status === "failed" && <p className="mt-5 text-[14px] text-chrome">Settlement failed: {c.error ?? "Stripe did not finalize the invoice."}</p>}
      </div>

      <Facts
        className="self-start"
        rows={[
          ["Job", tab.label],
          ["Rounds", done.length ? done.map((r) => r.label).join(", ") : "None"],
          [`${unitLabel.charAt(0).toUpperCase()}${unitLabel.slice(1)}s`, units(c.used.units)],
          ["Rate", `${profile.unit_price.formatted} per ${unitLabel}`],
          ["Limit", tab.limit.formatted],
          ["Used", c.used.formatted],
          ["Released to balance", c.released.formatted],
          ["Prepaid credits applied", c.credits_applied?.formatted ?? "Pending"],
          ["Due by card", c.amount_due?.formatted ?? "Pending"],
          ["Opened", clock(tab.opened_at)],
          ...(closed ? ([["Settled", clock(closed)]] as [string, string][]) : []),
          ["Stripe invoice", invoice ? <Out href={invoice.dashboard_url || invoice.hosted_url || undefined}>{invoice.id}</Out> : preview ? "Preview, none" : "None"],
        ]}
      />
    </div>
  );
}
