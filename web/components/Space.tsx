"use client";

import { useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  depth: number;
  phase: number;
}

// Small seeded generator so the sky is the same on every visit.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deep space, kept minimal: a sparse field of white stars on true black, drifting
 * almost imperceptibly, with the lit edge of a body just out of frame overhead.
 * No color. Holds still when the user prefers reduced motion.
 */
export function Space() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let stars: Star[] = [];

    const build = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const rand = seeded(7);
      const count = Math.round((w * h) / 8500);
      stars = Array.from({ length: count }, () => {
        const depth = rand();
        const bright = rand() > 0.94;
        return {
          x: rand() * w,
          y: rand() * h,
          r: bright ? 1.1 + rand() * 0.7 : 0.35 + depth * 0.6,
          a: bright ? 0.95 : 0.18 + depth * 0.5,
          depth,
          phase: rand() * Math.PI * 2,
        };
      });
    };

    let raf = 0;
    const t0 = performance.now();
    const draw = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const x = still ? s.x : (((s.x - t * (0.6 + s.depth * 2.2)) % w) + w) % w;
        const twinkle = still ? 1 : 0.78 + 0.22 * Math.sin(t * (0.5 + s.depth) + s.phase);
        ctx.globalAlpha = s.a * twinkle;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 1.05) {
          // the few bright ones get a faint halo
          ctx.globalAlpha = 0.07 * twinkle;
          ctx.beginPath();
          ctx.arc(x, s.y, s.r * 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (!still && !document.hidden) raf = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(raf);
      draw();
    };
    const ro = new ResizeObserver(() => {
      build();
      restart();
    });
    ro.observe(canvas);
    document.addEventListener("visibilitychange", restart);
    build();
    draw();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden bg-black">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      <div className="limb" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent" />
    </div>
  );
}
