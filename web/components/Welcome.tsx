"use client";

import { useState } from "react";
import { Spinner } from "./ui";
import type { TabConfig } from "@/lib/contract";
import { money, units } from "@/lib/money";
import type { ProfileId } from "@/lib/types";
import type { AccountController } from "@/lib/useAccount";

const COLS = "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] sm:grid-cols-[1.25rem_minmax(0,1fr)_5.5rem_6.5rem_6.5rem] items-center gap-x-4 sm:gap-x-6 2xl:gap-x-10";

export function Welcome({ config, ctl }: { config: TabConfig; ctl: AccountController }) {
  const [picked, setPicked] = useState<ProfileId>(config.defaults.profile);
  const profile = config.profiles.find((p) => p.id === picked) ?? config.profiles[0];
  const unit = config.job.unit_label;
  const limit = config.defaults.limit_units;
  const busy = ctl.busy !== null;

  return (
    <div className="rise">
      <h1 className="title max-w-[16ch] text-balance text-[36px] leading-[1.04] text-chrome min-[420px]:text-[42px] sm:text-[56px] xl:text-[68px] 2xl:text-[88px] xl:[@media(max-height:820px)]:text-[58px] -ml-[0.04em]">
        <span className="block text-balance">Don&rsquo;t give your agent a credit&nbsp;card.</span>
        <span className="block">Open it a&nbsp;tab.</span>
      </h1>
      <p className="mt-5 max-w-[52ch] text-pretty text-[17px] leading-relaxed text-steel 2xl:mt-7 2xl:text-[20px]">
        {config.seller.name}, {config.seller.city}. {config.seller.service}.
      </p>

      <fieldset className="mt-10 2xl:mt-16 [@media(max-height:820px)]:mt-7">
        <legend className="sr-only">Buyer</legend>

        <div className={`${COLS} label pb-3`} aria-hidden="true">
          <span />
          <span>Buyer</span>
          <span className="text-right sm:hidden">Pack of {units(config.defaults.pack_units)}</span>
          <span className="hidden text-right sm:block">Per {unit}</span>
          <span className="hidden text-right sm:block">Pack of {units(config.defaults.pack_units)}</span>
          <span className="hidden text-right sm:block">Tab of {units(limit)}</span>
        </div>

        <div role="presentation" className="border-b border-white/12">
          {config.profiles.map((p) => {
            const on = p.id === picked;
            const place = p.city === p.country_name ? p.city : `${p.city}, ${p.country_name}`;
            return (
              <label
                key={p.id}
                className={`${COLS} relative min-h-14 cursor-pointer border-t py-3 transition-colors outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-chrome 2xl:min-h-[72px] ${
                  on ? "border-chrome" : "border-white/12 hover:bg-white/[0.03]"
                }`}
              >
                <input type="radio" name="welcome-buyer" value={p.id} className="sr-only" checked={on} onChange={() => setPicked(p.id)} />
                <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full border transition-colors ${on ? "border-chrome" : "border-white/30"}`}>
                  <span className={`h-2.5 w-2.5 rounded-full bg-chrome transition-opacity ${on ? "opacity-100" : "opacity-0"}`} />
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-[17px] font-semibold tracking-[-0.02em] 2xl:text-[20px] ${on ? "text-chrome" : "text-silver"}`}>{p.buyer_name}</span>
                  <span className="block truncate text-[13px] text-steel 2xl:text-[14px]">
                    {p.city}
                    {place !== p.city && <span className="hidden sm:inline">{place.slice(p.city.length)}</span>} <span className="mono">{p.currency.toUpperCase()}</span>
                    <span className="sm:hidden"> &middot; <span className="nums">{p.unit_price.formatted}</span> per {unit}</span>
                  </span>
                </span>
                <span className={`figure nums text-right text-[17px] sm:hidden ${on ? "text-chrome" : "text-silver"}`}>{p.pack.formatted}</span>
                <span className={`figure nums hidden text-right text-[17px] sm:block 2xl:text-[20px] ${on ? "text-chrome" : "text-silver"}`}>{p.unit_price.formatted}</span>
                <span className={`figure nums hidden text-right text-[17px] sm:block 2xl:text-[20px] ${on ? "text-chrome" : "text-silver"}`}>{p.pack.formatted}</span>
                <span className={`figure nums hidden text-right text-[17px] sm:block 2xl:text-[20px] ${on ? "text-chrome" : "text-silver"}`}>{money(limit, p).formatted}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 2xl:mt-12">
        <button type="button" className="btn btn-chrome min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => ctl.createAccount(profile.id)}>
          {ctl.busy === "create" && <Spinner />}
          Continue as {profile.buyer_name}
        </button>
      </div>
    </div>
  );
}
