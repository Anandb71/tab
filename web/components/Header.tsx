"use client";

import { LiquidGlass } from "./LiquidGlass";
import type { BuyerProfile } from "@/lib/types";
import type { AccountController } from "@/lib/useAccount";

export const STEPS = ["Pack", "Tab", "Rounds", "Check"];

/** The bar that floats over the page: wordmark, progress, buyer, and the way back to the start. */
export function Header({ ctl, step, profile, preview }: { ctl: AccountController; step: number; profile?: BuyerProfile; preview: boolean }) {
  // Before the first step (the welcome screen) no step is current.
  const current = step < 0 ? -1 : Math.min(step, STEPS.length - 1);
  const stepLabel = current < 0 ? "Not started" : `Step ${current + 1} of ${STEPS.length}: ${STEPS[current]}`;
  return (
    <header className="sticky top-3 z-20 pt-3">
      <LiquidGlass className="flex h-[52px] items-center justify-between gap-3 overflow-hidden pl-5 pr-2 text-[13px] leading-none sm:pl-6">
        <div className="flex min-w-0 shrink-0 items-center gap-5 lg:gap-6">
          <span className="whitespace-nowrap text-[13px] font-semibold tracking-[0.22em] text-chrome">SOLISTAIR</span>

          {/* Wide screens: a quiet segmented indicator. */}
          <ol className="hidden h-8 items-center rounded-full bg-white/[0.05] p-[3px] lg:flex" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li
                key={s}
                aria-current={i === current ? "step" : undefined}
                className={`flex h-[26px] items-center whitespace-nowrap rounded-full px-3 font-medium transition-colors duration-200 ${
                  i === current ? "bg-white/[0.14] text-chrome" : i < current ? "text-silver" : "text-steel"
                }`}
              >
                {s}
              </li>
            ))}
          </ol>

          {/* Narrow screens: four ticks and the current step's name. */}
          <div className="hidden items-center gap-2.5 min-[520px]:flex lg:hidden" aria-label={stepLabel} role="img">
            <span className="flex items-center gap-[3px]">
              {STEPS.map((s, i) => (
                <span key={s} className={`h-[3px] w-3 rounded-full ${i <= current ? "bg-chrome" : "bg-white/20"}`} />
              ))}
            </span>
            {current >= 0 && <span className="hidden whitespace-nowrap font-medium text-silver sm:inline">{STEPS[current]}</span>}
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          {profile && (
            <span className="hidden min-w-0 items-baseline gap-1.5 whitespace-nowrap lg:flex">
              <span className="truncate font-medium text-chrome">{profile.buyer_name}</span>
              <span className="hidden text-steel xl:inline">
                {profile.city}, {profile.currency.toUpperCase()}
              </span>
            </span>
          )}
          {ctl.mode && (
            <span className="hidden h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-medium text-silver shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] md:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${preview ? "bg-steel" : "bg-chrome"}`} />
              {preview ? "Preview data" : "Stripe sandbox"}
            </span>
          )}
          {ctl.mode && (
            <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-silver min-[375px]:inline-flex md:hidden">
              <span className={`h-1.5 w-1.5 rounded-full ${preview ? "bg-steel" : "bg-chrome"}`} />
              {preview ? "Preview" : "Sandbox"}
            </span>
          )}
          {profile && (
            <button type="button" className="btn btn-glass !min-h-10 h-10 shrink-0 sm:!min-h-9 sm:h-9 !px-4 !text-[13px]" onClick={ctl.startOver}>
              Start over
            </button>
          )}
        </div>
      </LiquidGlass>
    </header>
  );
}
