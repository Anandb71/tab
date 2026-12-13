"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** A section of the page. Deliberately not a card: content sits directly on the ground. */
export function Panel({ children, className = "", as: Tag = "section", label, bare = false }: { children: ReactNode; className?: string; as?: "section" | "div" | "aside"; label?: string; bare?: boolean }) {
  return (
    <Tag aria-label={label} className={`${bare ? "" : "flow"} ${className}`}>
      {children}
    </Tag>
  );
}

/** Label left, value right, one hairline between rows. */
export function Facts({ rows, className = "" }: { rows: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={`facts ${className}`}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small state marker. Shape carries the meaning, not color. */
export function Pill({ children, tone = "quiet", live = false }: { children: ReactNode; tone?: "quiet" | "bright" | "outline"; live?: boolean }) {
  const tones = {
    quiet: "bg-white/8 text-silver",
    bright: "bg-chrome text-black",
    outline: "text-chrome shadow-[inset_0_0_0_1px_rgb(255_255_255/0.45)]",
  } as const;
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium ${tones[tone]}`}>
      {live && <span className={`breathe h-1.5 w-1.5 rounded-full ${tone === "bright" ? "bg-black" : "bg-chrome"}`} />}
      {children}
    </span>
  );
}

export function Spinner() {
  return <span aria-hidden className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}

/** Eases a number toward its target so figures pour instead of jumping. */
export function useTween(target: number, ms = 450): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const current = useRef(target);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      setValue(target);
      return;
    }
    from.current = current.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      current.current = from.current + (target - from.current) * eased;
      setValue(current.current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // A background tab gets no animation frames: land on the target so the figure is never stale.
    const settle = window.setTimeout(() => {
      current.current = target;
      setValue(target);
    }, ms + 400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [target, ms]);

  return value;
}

export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="chip"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text.replace(/\s+/g, ""));
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        } catch {
          /* clipboard blocked: the number is on screen to type */
        }
      }}
    >
      <span className="mono text-chrome">{text}</span>
      <span className="text-steel">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** Opens in a new tab; renders plain text when there is no URL to open. */
export function Out({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <span className="mono text-silver">{children}</span>;
  return (
    <a className="link mono" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
