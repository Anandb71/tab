"use client";

import { Chrome } from "./Chrome";
import { money, units } from "@/lib/money";
import type { BuyerProfile, Tab } from "@/lib/types";

/**
 * The tab, drawn as a vessel.
 * Chrome is money actually poured. Frosted glass is money reserved for work in flight.
 * An outlined ghost past the limit line is a round that was refused before it started.
 */
export function Gauge({ tab, profile, unitLabel }: { tab: Tab; profile: BuyerProfile; unitLabel: string }) {
  const limit = tab.limit.units;
  const spent = tab.spent.units;
  const reserved = tab.reserved.units;
  const pouring = tab.rounds.some((r) => r.state === "running");
  const refused = tab.cut_off ? tab.cut_off.needed.units : 0;

  // The API moves units from reserved to spent as each listing finishes, so spent already
  // includes rounds in flight. Summing the rounds also covers a source that commits at the end.
  const poured = Math.max(spent, tab.rounds.reduce((n, r) => n + r.done.units, 0));
  const committed = Math.max(spent + reserved, poured);

  // When a round is refused the scale stretches so the overshoot can be seen past the limit.
  const total = Math.max(limit, committed + refused, 1);
  const pct = (n: number) => `${(n / total) * 100}%`;
  const stretched = total > limit;

  const legend = [
    { name: "Spent", value: tab.spent, hint: "finished work", swatch: "bg-chrome" },
    { name: "Reserved", value: tab.reserved, hint: "held for rounds in flight", swatch: "reserved-fill" },
    { name: "Room", value: tab.room, hint: "can still be authorized", swatch: "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)]" },
  ];

  return (
    <div>
      <div
        className="well relative h-14 sm:h-16"
        role="meter"
        aria-label="Tab usage against its limit"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={poured}
        aria-valuetext={`${money(poured, profile).formatted} poured of a ${tab.limit.formatted} limit`}
      >
        <div className="absolute inset-[5px] overflow-hidden rounded-full">
          {/* reserved: frosted, behind the chrome */}
          <div className="reserved-fill absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-linear" style={{ width: pct(committed) }} />

          {/* poured: liquid chrome, revealed left to right */}
          <div
            className="absolute inset-0 transition-[clip-path] duration-300 ease-linear"
            style={{ clipPath: `inset(0 ${100 - (poured / total) * 100}% 0 0 round 999px)` }}
          >
            <Chrome className="h-full w-full" scale={0.42} speed={pouring ? 2.4 : 0.7} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/35 via-transparent to-black/45" />
          </div>

          {/* refused: outline only, sitting past the limit */}
          {refused > 0 && (
            <div className="refused-fill rise absolute inset-y-0 rounded-full" style={{ left: pct(committed), width: pct(refused) }} />
          )}
        </div>

        {/* the limit line */}
        <div className="pointer-events-none absolute -inset-y-2 transition-[left] duration-500" style={{ left: `calc(${pct(limit)} - ${limit >= total ? 6 : 1}px)` }}>
          <div className="h-full w-0.5 rounded-full bg-chrome shadow-[0_0_12px_rgb(255_255_255/0.8)]" />
        </div>

        {/* last call: 80% of the limit */}
        <div className="pointer-events-none absolute inset-y-[5px] w-px bg-white/35" style={{ left: pct(limit * 0.8) }} />
      </div>

      {/* scale captions */}
      <div className="relative mt-3 h-5 text-[13px] text-steel">
        <span className="absolute left-0">0</span>
        {/* While the scale is stretched past the limit the two captions would collide, so only the limit is named. */}
        {!stretched && (
          <span className="absolute -translate-x-1/2 max-sm:hidden" style={{ left: pct(limit * 0.8) }}>
            Last call
          </span>
        )}
        <span className="nums absolute -translate-x-full whitespace-nowrap text-chrome" style={{ left: pct(limit) }}>
          Limit {tab.limit.formatted}
        </span>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-3 sm:gap-6">
        {legend.map((l) => (
          <div key={l.name}>
            <dt className="flex items-center gap-2 text-[13px] text-steel">
              <span className={`h-2.5 w-2.5 rounded-full ${l.swatch}`} />
              {l.name}
            </dt>
            <dd className="nums mt-1 text-[22px] font-medium tracking-tight text-chrome">{l.value.formatted}</dd>
            <dd className="nums text-[13px] text-steel" title={l.hint}>
              {units(l.value.units)} {unitLabel}s
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
