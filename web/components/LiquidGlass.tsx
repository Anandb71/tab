"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A bar of clear glass floating above the page, drawn from its optics.
 *
 * The bar is a slab with a rounded rim. Looking straight down, the flat middle shows the page
 * undisturbed; on the rim the surface tilts, so the line of sight bends on entering the glass
 * (Snell's law: sin(i) = n sin(t)) and lands on the page further in.
 *
 * Glass does not have one refractive index. n rises as the wavelength shortens (Cauchy's
 * equation, n = A + B / wavelength^2), so blue bends more than red and a white edge seen through
 * the rim comes apart into a thin spectrum. That is prism dispersion. Each colour channel is
 * therefore displaced by its own amount, worked out from its own index.
 *
 * The same surface normals light the rim: a highlight where the surface faces half-way between
 * the eye and the light overhead, a weaker one on the far side where light crosses the slab and
 * comes back, and a Fresnel term (Schlick) that makes the glass more mirror-like at grazing angles.
 *
 * Refraction runs as an SVG filter inside backdrop-filter, which only Chromium supports.
 * Other browsers keep the frosted fallback from the stylesheet.
 */

// Cauchy coefficients. A real crown glass has B near 0.004 um^2; this is about ten times
// more dispersive so the spectrum is wide enough to see on a rim a few pixels deep.
const CAUCHY_A = 1.4;
const CAUCHY_B = 0.05;
const WAVELENGTH_UM = { r: 0.64, g: 0.54, b: 0.46 };
const indexAt = (um: number) => CAUCHY_A + CAUCHY_B / (um * um);
const N = { r: indexAt(WAVELENGTH_UM.r), g: indexAt(WAVELENGTH_UM.g), b: indexAt(WAVELENGTH_UM.b) };

// The slab, in CSS pixels.
const THICKNESS = 16; // height of the glass at its flat middle
const HOVER = 44; // gap between the underside of the glass and the page behind it

/** Angle between the line of sight inside the glass and the vertical, for a surface of this slope. */
function bend(slope: number, n: number) {
  const incident = Math.atan(slope);
  return incident - Math.asin(Math.sin(incident) / n);
}

/** How far sideways the line of sight lands, at depth t (0 at the edge, 1 where the rim ends). */
function shift(t: number, rim: number, n: number) {
  const height = THICKNESS * (1 - (1 - t) * (1 - t));
  const slope = ((2 * THICKNESS) / rim) * (1 - t);
  return (height + HOVER) * Math.tan(bend(slope, n));
}

/** Distance inside a rounded rectangle, and the outward direction at that point. */
function locate(px: number, py: number, w: number, h: number, r: number) {
  const dx = px - w / 2;
  const dy = py - h / 2;
  const qx = Math.abs(dx) - (w / 2 - r);
  const qy = Math.abs(dy) - (h / 2 - r);
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    return { depth: r - len, ox: (qx / len) * Math.sign(dx), oy: (qy / len) * Math.sign(dy) };
  }
  if (qx > qy) return { depth: r - qx, ox: Math.sign(dx) || 1, oy: 0 };
  return { depth: r - qy, ox: 0, oy: Math.sign(dy) || 1 };
}

interface Optics {
  map: string;
  shine: string;
  w: number;
  h: number;
  scale: { r: number; g: number; b: number };
}

function build(w: number, h: number): Optics | null {
  const r = h / 2;
  const rim = Math.min(r * 0.72, 20);

  // The largest shift per channel sets that channel's displacement scale.
  const peak = { r: 0, g: 0, b: 0 };
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    peak.r = Math.max(peak.r, shift(t, rim, N.r));
    peak.g = Math.max(peak.g, shift(t, rim, N.g));
    peak.b = Math.max(peak.b, shift(t, rim, N.b));
  }
  const span = peak.g * 2; // feDisplacementMap moves by scale * (channel - 0.5)

  // 1. Displacement map: red carries x, green carries y, mid grey means "do not move".
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mapCtx = mapCanvas.getContext("2d");
  if (!mapCtx) return null;
  const map = mapCtx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = locate(x + 0.5, y + 0.5, w, h, r);
      const i = (y * w + x) * 4;
      let mx = 0;
      let my = 0;
      if (p.depth >= 0 && p.depth < rim) {
        const d = shift(p.depth / rim, rim, N.g);
        // The surface normal leans outward on the rim, so the sight line bends inward.
        mx = -p.ox * d;
        my = -p.oy * d;
      }
      map.data[i] = Math.max(0, Math.min(255, Math.round(128 + (mx / span) * 255)));
      map.data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (my / span) * 255)));
      map.data[i + 2] = 128;
      map.data[i + 3] = 255;
    }
  }
  mapCtx.putImageData(map, 0, 0);

  // 2. Reflections, at device resolution so the highlight stays crisp.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sw = Math.round(w * dpr);
  const sh = Math.round(h * dpr);
  const shineCanvas = document.createElement("canvas");
  shineCanvas.width = sw;
  shineCanvas.height = sh;
  const shineCtx = shineCanvas.getContext("2d");
  if (!shineCtx) return null;
  const shine = shineCtx.createImageData(sw, sh);

  // Light comes from the lit horizon above the bar. Half vectors toward the eye (0, 0, 1).
  const half = (lx: number, ly: number, lz: number) => {
    const l = Math.hypot(lx, ly, lz);
    const hx = lx / l;
    const hy = ly / l;
    const hz = lz / l + 1;
    const hl = Math.hypot(hx, hy, hz);
    return [hx / hl, hy / hl, hz / hl] as const;
  };
  const key = half(-0.22, -1, 0.5); // overhead, a little to the left
  const back = half(0.22, 1, 0.5); // the same light after crossing the slab
  const f0 = ((N.g - 1) / (N.g + 1)) ** 2;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const p = locate((x + 0.5) / dpr, (y + 0.5) / dpr, w, h, r);
      if (p.depth < 0) continue;
      const t = Math.min(p.depth / rim, 1);
      const slope = ((2 * THICKNESS) / rim) * (1 - t);
      const len = Math.hypot(slope, 1);
      const nx = (slope * p.ox) / len;
      const ny = (slope * p.oy) / len;
      const nz = 1 / len;

      const direct = Math.max(0, nx * key[0] + ny * key[1] + nz * key[2]) ** 90;
      const through = Math.max(0, nx * back[0] + ny * back[1] + nz * back[2]) ** 90 * 0.38;
      const fresnel = f0 + (1 - f0) * (1 - nz) ** 5;
      // The very edge: a hairline that is brightest where it faces the light.
      const facing = Math.max(0, -p.oy * 0.95 - p.ox * 0.2);
      const away = Math.max(0, p.oy * 0.95 + p.ox * 0.2);
      const edge = Math.exp(-(p.depth * p.depth) / 1.1) * (0.12 + 0.6 * facing + 0.22 * away);

      const a = Math.min(1, direct * 0.85 + through + fresnel * 0.9 * (0.35 + 0.65 * facing) + edge);
      const i = (y * sw + x) * 4;
      shine.data[i] = 255;
      shine.data[i + 1] = 255;
      shine.data[i + 2] = 255;
      shine.data[i + 3] = Math.round(a * 255);
    }
  }
  shineCtx.putImageData(shine, 0, 0);

  return {
    map: mapCanvas.toDataURL("image/png"),
    shine: shineCanvas.toDataURL("image/png"),
    w,
    h,
    scale: { r: (span * peak.r) / peak.g, g: span, b: (span * peak.b) / peak.g },
  };
}

/** SVG filters inside backdrop-filter work in Chromium only; userAgentData exists only there. */
function refractionSupported() {
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return Array.isArray(brands) && brands.some((b) => b.brand === "Chromium");
}

const ONLY = {
  r: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  g: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  b: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
};

export function LiquidGlass({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const base = `lg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [optics, setOptics] = useState<Optics | null>(null);
  const [refract, setRefract] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setRefract(refractionSupported());
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const w = Math.round(el.offsetWidth);
        const h = Math.round(el.offsetHeight);
        if (w < 8 || h < 8) return;
        setOptics((prev) => (prev && prev.w === w && prev.h === h ? prev : build(w, h)));
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  // A new id per size, so the browser re-reads the filter after a resize.
  const id = optics ? `${base}-${optics.w}x${optics.h}` : base;
  const live = refract && optics !== null;
  const glass = live ? `url(#${id}) saturate(1.25)` : undefined;

  return (
    <div ref={ref} className={`liquid ${className}`} style={live ? { backdropFilter: glass, WebkitBackdropFilter: glass } : undefined}>
      {live && optics && (
        <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage href={optics.map} x="0" y="0" width={optics.w} height={optics.h} preserveAspectRatio="none" result="map" />
            {/* A light frost keeps the labels readable over whatever scrolls underneath. */}
            <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="frost" />
            {/* One refraction per colour channel, each with its own strength. */}
            <feDisplacementMap in="frost" in2="map" scale={optics.scale.r} xChannelSelector="R" yChannelSelector="G" result="bentR" />
            <feColorMatrix in="bentR" type="matrix" values={ONLY.r} result="red" />
            <feDisplacementMap in="frost" in2="map" scale={optics.scale.g} xChannelSelector="R" yChannelSelector="G" result="bentG" />
            <feColorMatrix in="bentG" type="matrix" values={ONLY.g} result="green" />
            <feDisplacementMap in="frost" in2="map" scale={optics.scale.b} xChannelSelector="R" yChannelSelector="G" result="bentB" />
            <feColorMatrix in="bentB" type="matrix" values={ONLY.b} result="blue" />
            <feBlend in="red" in2="green" mode="screen" result="redGreen" />
            <feBlend in="redGreen" in2="blue" mode="screen" />
          </filter>
        </svg>
      )}
      {optics && <span aria-hidden className="liquid-shine" style={{ backgroundImage: `url(${optics.shine})` }} />}
      {children}
    </div>
  );
}
