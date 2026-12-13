"use client";

import { money, units } from "@/lib/money";
import type { BuyerProfile, Tab } from "@/lib/types";

/**
 * The tab as an instrument: spent (solid), reserved (hatched), a refused round (outlined, past the limit).
 * The API moves units from reserved to spent as work finishes, so spent + reserved is the committed total.
 */
export function Gauge({ tab, profile, unitLabel }: { tab: Tab; profile: BuyerProfile; unitLabel: string }) {
  const limit = tab.limit.units;
  const spent = tab.spent.units;
  const reserved = tab.reserved.units;
  const refused = tab.cut_off ? tab.cut_off.needed.units : 0;
  const committed = spent + reserved;

  const total = Math.max(limit, committed + refused, 1);
  const pct = (n: number) => `${Math.min(100, (n / total) * 100)}%`;
  const stretched = total > limit;
  const used = limit ? Math.round((spent / limit) * 100) : 0;

  const legend = [
    { name: "Spent", value: tab.spent, swatch: "bg-chrome" },
    { name: "Reserved", value: tab.reserved, swatch: "reserved-fill" },
    { name: "Room", value: tab.room, swatch: "shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)]" },
  ];

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-[13px] text-steel">
        <span className="nums">
          <span className="text-chrome">{used}%</span> of limit spent
        </span>
        <span className="nums">{tab.last_call ? "Past last call" : `Last call at ${money(Math.round(limit * 0.8), profile).formatted}`}</span>
      </div>

      <div
        className="relative mt-3 h-3"
        role="meter"
        aria-label="Tab usage against its limit"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={spent}
        aria-valuetext={`${tab.spent.formatted} spent of a ${tab.limit.formatted} limit`}
      >
        <div className="absolute inset-y-0 left-0 overflow-hidden rounded-[3px] bg-white/[0.07]" style={{ width: pct(limit) }} />
        <div className="reserved-fill absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-300 ease-linear" style={{ width: pct(committed) }} />
        <div className="absolute inset-y-0 left-0 rounded-[3px] bg-chrome transition-[width] duration-300 ease-linear" style={{ width: pct(spent) }} />
        {refused > 0 && <div className="refused-fill absolute inset-y-0 rounded-[3px]" style={{ left: pct(committed), width: pct(refused) }} />}
        {/* last call tick at 80% of the limit */}
        <div className="pointer-events-none absolute -bottom-1 -top-1 w-px bg-white/40" style={{ left: pct(limit * 0.8) }} />
        {/* limit marker */}
        <div className="pointer-events-none absolute -bottom-2 -top-2 w-0.5 -translate-x-1/2 bg-chrome" style={{ left: pct(limit) }} />
      </div>

      <div className="nums relative mt-3 h-5 text-[12px] text-steel">
        <span className="absolute left-0">{money(0, profile).formatted}</span>
        {!stretched && (
          <span className="absolute -translate-x-1/2 whitespace-nowrap max-sm:hidden" style={{ left: pct(limit * 0.8) }}>
            80%
          </span>
        )}
        <span className={`absolute whitespace-nowrap text-chrome ${stretched ? "-translate-x-1/2" : "-translate-x-full"}`} style={{ left: pct(limit) }}>
          Limit {tab.limit.formatted}
        </span>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-white/10 pt-4 sm:gap-8">
        {legend.map((l) => (
          <div key={l.name} className="min-w-0">
            <dt className="flex items-center gap-2 text-[13px] text-steel">
              <span className={`h-2 w-2 shrink-0 rounded-[2px] ${l.swatch}`} />
              {l.name}
            </dt>
            <dd className="nums mt-1.5 truncate text-[20px] font-medium tracking-[-0.01em] text-chrome sm:text-[22px]">{l.value.formatted}</dd>
            <dd className="nums mt-0.5 text-[12px] text-steel">
              {units(l.value.units)} {unitLabel}s
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
