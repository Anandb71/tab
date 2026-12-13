import type { BuyerProfile, Money } from "./types";

type Priced = Pick<BuyerProfile, "currency" | "locale" | "unit_price_minor">;

/** Same arithmetic as the backend's money(): a unit count priced in the buyer's currency. */
export function money(units: number, p: Priced): Money {
  const minor = Math.round(units * Number(p.unit_price_minor) * 1e6) / 1e6;
  const wholeCents = Math.abs(minor - Math.round(minor)) < 1e-9;
  const formatted = new Intl.NumberFormat(p.locale, {
    style: "currency",
    currency: p.currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: wholeCents ? 2 : 4,
  })
    .format(minor / 100)
    // The backend writes Singapore dollars as S$, so a US buyer and a Singapore buyer never look alike.
    .replace(/^\$/, p.currency.toLowerCase() === "sgd" ? "S$" : "$");
  return { units, minor, currency: p.currency, formatted };
}

export function units(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function plural(n: number, word: string): string {
  return `${units(n)} ${word}${n === 1 ? "" : "s"}`;
}

export function clock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
