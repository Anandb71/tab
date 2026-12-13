"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CopyText, Out, Spinner } from "./ui";
import type { TabConfig } from "@/lib/contract";
import { money, plural, units } from "@/lib/money";
import type { AccountState, BuyerProfile, ProfileId, Tab } from "@/lib/types";
import type { AccountController } from "@/lib/useAccount";

const FLAGS: Record<string, string> = { US: "United States", GB: "United Kingdom", SG: "Singapore" };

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
      <h1 className="title chrome-text max-w-[18ch] pb-1 text-[40px] sm:text-[56px]">Don&rsquo;t give your agent a credit card. Open it a tab.</h1>
      <p className="mt-6 max-w-[62ch] text-[17px] leading-relaxed text-silver">
        {config.seller.name} in {config.seller.city} sells {lowerFirst(config.seller.service)}. Pick a buyer abroad, then watch one job run under a spending limit:
        prepaid in their currency, metered by the {config.job.unit_label}, paused at the limit, settled on Stripe.
      </p>

      <fieldset className="mt-10">
        <legend className="text-[15px] font-medium text-chrome">Who is buying?</legend>
        <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-3">
          {config.profiles.map((p) => {
            const on = p.id === picked;
            return (
              <label
                key={p.id}
                className={`block cursor-pointer border-t-2 pt-4 transition ${on ? "border-chrome" : "border-white/12 opacity-60 hover:opacity-100"}`}
              >
                <input type="radio" name="profile" className="sr-only" checked={on} onChange={() => setPicked(p.id)} />
                <span className="block text-[17px] font-medium leading-snug text-chrome">{p.buyer_name}</span>
                <span className="mt-1 block text-[14px] text-steel">
                  {p.city === p.country_name ? p.city : `${p.city}, ${FLAGS[p.country] ?? p.country_name}`}
                </span>
                <span className="nums mt-5 block text-[14px] text-silver">
                  {p.unit_price.formatted} per {config.job.unit_label}
                </span>
                <span className="nums block text-[14px] text-steel">Pays in {p.currency.toUpperCase()}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <button type="button" className="btn btn-chrome mt-8" disabled={ctl.busy !== null} onClick={() => ctl.createAccount(profile.id)}>
        <Busy on={ctl.busy === "create"}>Create buyer</Busy>
      </button>
    </div>
  );
}

function lowerFirst(s: string) {
  return s.startsWith("AI") ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// 1. Buy a pack
// ---------------------------------------------------------------------------

export function BuyPack({ profile, config, ctl, preview }: { profile: BuyerProfile; config: TabConfig; ctl: AccountController; preview: boolean }) {
  return (
    <div className="rise">
      <h1 className="title text-[34px] text-chrome sm:text-[44px]">Buy a pack</h1>
      <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-silver">
        {plural(profile.pack.units, config.job.unit_label)} for <span className="nums text-chrome">{profile.pack.formatted}</span>, paid once in {profile.currency.toUpperCase()} through
        Stripe Checkout. One card payment covers many jobs, so half-cent work never has to clear a card on its own.
      </p>

      {!preview && (
        <div className="mt-7">
          <p className="text-[14px] text-steel">Stripe sandbox. Pay with this test card, any future expiry and any CVC.</p>
          <div className="mt-3">
            <CopyText text={profile.test_card} label="test card number" />
          </div>
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-chrome" disabled={ctl.busy !== null} onClick={() => ctl.topup()}>
          <Busy on={ctl.busy === "topup"}>{preview ? `Credit a ${profile.pack.formatted} pack` : `Pay ${profile.pack.formatted} with Stripe`}</Busy>
        </button>
        {preview && <p className="max-w-[40ch] text-[14px] text-steel">Preview data: no Checkout opens and nothing is charged.</p>}
      </div>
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
      <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-silver">
        Money paid is not permission to spend it. The tab is. Set the most this job may spend; the worker can never raise it.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-5">
        <div className="well flex items-center gap-1 p-1.5">
          <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Lower the limit by ${step}`} disabled={limit - step < step} onClick={() => setLimit((l) => l - step)}>
            &minus;
          </button>
          <div className="min-w-[11rem] px-3 text-center" aria-live="polite">
            <div className="figure text-[30px] text-chrome">{money(limit, profile).formatted}</div>
            <div className="nums text-[13px] text-steel">{plural(limit, config.job.unit_label)}</div>
          </div>
          <button type="button" className="btn btn-glass h-11 w-11 !p-0 text-xl" aria-label={`Raise the limit by ${step}`} disabled={limit + step > max} onClick={() => setLimit((l) => l + step)}>
            +
          </button>
        </div>
        <p className="nums text-[14px] text-steel">
          {state.balance.available.formatted} prepaid and available
        </p>
      </div>

      <button type="button" className="btn btn-chrome mt-8" disabled={ctl.busy !== null || limit > max} onClick={() => ctl.openTab(limit, config.job.title)}>
        <Busy on={ctl.busy === "open"}>Open tab with a {money(limit, profile).formatted} limit</Busy>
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
  const fits = totalUnits <= tab.room.units;

  const toggle = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  return (
    <div className={compact ? "" : "rise"}>
      {!compact && (
        <p className="max-w-[60ch] text-[17px] leading-relaxed text-silver">
          Order rounds for the agent. Each is one language over the whole catalog, and each reserves its full cost before a single {config.job.unit_label} is touched.
        </p>
      )}
      <div className={`flex flex-wrap gap-2 ${compact ? "" : "mt-6"}`} role="group" aria-label="Rounds to order">
        {config.job.rounds.map((r) => (
          <button key={r.key} type="button" className="chip" aria-pressed={picked.includes(r.key) && !ordered.has(r.key)} disabled={ordered.has(r.key)} onClick={() => toggle(r.key)}>
            {r.label}
            {ordered.has(r.key) && <span className="text-steel">ordered</span>}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className={`btn ${compact ? "btn-glass" : "btn-chrome"}`} disabled={ctl.busy !== null || chosen.length === 0} onClick={() => ctl.run(chosen.map((r) => r.key)).then(() => setPicked([]))}>
          <Busy on={ctl.busy === "run"}>{chosen.length === 0 ? "Pick a round" : `Order ${chosen.length === 1 ? `the ${chosen[0].label} round` : `${chosen.length} rounds`}`}</Busy>
        </button>
        {chosen.length > 0 && (
          <p className="nums max-w-[46ch] text-[14px] text-steel">
            {units(totalUnits)} {config.job.unit_label}s, {money(totalUnits, profile).formatted}, against {tab.room.formatted} of room.{" "}
            {!fits && <span className="text-chrome">Not all of it fits: only what fits will start.</span>}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Cut off: the buyer's decision
// ---------------------------------------------------------------------------

export function CutOff({ tab, ctl, onBuyPack, approveUrl }: { tab: Tab; ctl: AccountController; onBuyPack: () => void; approveUrl: string }) {
  const c = tab.cut_off;
  if (!c) return null;
  const needsPayment = c.payment_needed.units > 0;

  return (
    <div className="rise grid gap-8 md:grid-cols-[1fr_auto]">
      <div>
        <h2 className="title text-[26px] text-chrome sm:text-[30px]">{c.round_label} was cut off before it started</h2>
        <p className="nums mt-3 max-w-[56ch] text-[17px] leading-relaxed text-silver">
          It needs {c.needed.formatted} and only {c.room.formatted} is left under the limit. Nothing was spent on it. Raise the limit to at least{" "}
          <span className="text-chrome">{c.min_limit.formatted}</span> and it resumes on its own.
        </p>

        {needsPayment ? (
          <div className="mt-6">
            <p className="nums max-w-[52ch] text-[15px] text-silver">
              The prepaid balance is {c.payment_needed.formatted} short of that. Buy a pack first, then approve.
            </p>
            <button type="button" className="btn btn-chrome mt-4" disabled={ctl.busy !== null} onClick={onBuyPack}>
              <Busy on={ctl.busy === "topup"}>Buy a pack</Busy>
            </button>
          </div>
        ) : (
          <>
            <div className="mt-6 flex flex-wrap gap-3">
              {c.options.map((o, i) => (
                <button key={o.id} type="button" className={`btn ${i === 0 ? "btn-chrome" : "btn-glass"}`} disabled={ctl.busy !== null} onClick={() => ctl.approve({ option: o.id, version: tab.version })}>
                  <Busy on={ctl.busy === "approve" && i === 0}>{o.id === "buffer" ? `${o.label}, with headroom` : o.label}</Busy>
                </button>
              ))}
            </div>
            <p className="nums mt-4 max-w-[52ch] text-[14px] text-steel">
              No card payment. Another round only releases money already prepaid: {c.available_outside_tab.formatted} is available outside this tab.
            </p>
          </>
        )}
      </div>

      <div className="flex items-center gap-4 self-start md:flex-col md:items-start">
        <div className="rounded-xl bg-black p-2.5 shadow-[0_0_0_1px_rgb(255_255_255/0.14)]">
          <QRCodeSVG value={approveUrl} size={112} bgColor="#000000" fgColor="#f4f5f7" level="M" />
        </div>
        <p className="max-w-[18ch] text-[13px] leading-snug text-steel">
          Approve from a phone.{" "}
          <a className="link" href={approveUrl} target="_blank" rel="noreferrer">
            Open the approval page
          </a>
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Close out, settling, the check
// ---------------------------------------------------------------------------

export function Settling({ tab }: { tab: Tab }) {
  const check = tab.check;
  const seen = check?.stripe_units_seen ?? 0;
  const used = check?.used.units ?? tab.spent.units;
  return (
    <div className="rise" aria-live="polite">
      <h2 className="title text-[26px] text-chrome sm:text-[30px]">Settling the check on Stripe</h2>
      <p className="nums mt-3 max-w-[56ch] text-[17px] leading-relaxed text-silver">
        Usage is being invoiced against the prepaid credits. Stripe has counted {units(seen)} of {units(used)} units so far. This takes about a minute, because Stripe&rsquo;s meter adds usage up a little behind the work.
      </p>
      <div className="well mt-6 h-3 max-w-md overflow-hidden p-[3px]">
        <div className="h-full rounded-full bg-chrome transition-[width] duration-500" style={{ width: `${used ? Math.min(100, (seen / used) * 100) : 100}%` }} />
      </div>
    </div>
  );
}

export function TheCheck({ tab, onNext, preview }: { tab: Tab; onNext: () => void; preview: boolean }) {
  const c = tab.check;
  if (!c) return null;
  const lines = [
    { name: "Limit held", value: tab.limit.formatted },
    { name: "Used", value: c.used.formatted, strong: true },
    { name: "Released back to the balance", value: c.released.formatted },
    { name: "Covered by prepaid credits", value: c.credits_applied?.formatted ?? "Pending" },
    { name: "Due by card", value: c.amount_due?.formatted ?? "Pending" },
  ];
  return (
    <div className="rise grid gap-10 md:grid-cols-[1.1fr_1fr]">
      <div>
        <h1 className="title text-[34px] text-chrome sm:text-[44px]">The check</h1>
        <p className="nums mt-4 max-w-[48ch] text-[17px] leading-relaxed text-silver">
          {tab.label} is closed. Only what was used was charged, and the rest of the limit went back to the balance.
        </p>
        <div className="mt-8">
          <div className="text-[14px] text-steel">Used</div>
          <div className="figure chrome-text mt-1 text-[64px] sm:text-[88px]">{c.used.formatted}</div>
        </div>
        <button type="button" className="btn btn-chrome mt-8" onClick={onNext}>
          Open another tab
        </button>
      </div>

      <div className="self-start md:border-l md:border-white/10 md:pl-10">
        <dl className="divide-y divide-white/8">
          {lines.map((l) => (
            <div key={l.name} className="flex items-baseline justify-between gap-6 py-3 first:pt-0">
              <dt className="text-[15px] text-steel">{l.name}</dt>
              <dd className={`nums text-[17px] ${l.strong ? "font-semibold text-chrome" : "text-silver"}`}>{l.value}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-6 pt-3">
            <dt className="text-[15px] text-steel">Stripe invoice</dt>
            <dd className="text-[15px]">
              {c.stripe_invoice ? <Out href={c.stripe_invoice.hosted_url || c.stripe_invoice.dashboard_url || undefined}>{c.stripe_invoice.id}</Out> : <span className="text-steel">None</span>}
            </dd>
          </div>
        </dl>
        {preview && <p className="mt-4 text-[13px] text-steel">Preview data: this invoice id is a placeholder, not a Stripe object.</p>}
        {c.status === "failed" && <p className="mt-4 text-[14px] text-chrome">Settlement failed: {c.error ?? "Stripe did not finalize the invoice."}</p>}
      </div>
    </div>
  );
}
