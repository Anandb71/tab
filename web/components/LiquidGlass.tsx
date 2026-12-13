"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A slab of clear glass floating above the page, drawn from its optics.
 *
 * The slab is optically flat across its body: looking straight down, the page passes through
 * undisturbed apart from a light frost. Only a thin rim (RIM px) curves away, with a squircle
 * profile z(t) = (1 - (1 - t)^4)^(1/4), so the surface tilts gently at first and steeply right at
 * the edge. Where it tilts, the line of sight bends on entering the glass (Snell's law:
 * sin(i) = n sin(t)) and lands further in, which compresses the page just inside the edge.
 *
 * Glass does not have one refractive index. n rises as the wavelength shortens (Cauchy's
 * equation, n = A + B / wavelength^2), so blue bends more than red and a bright edge seen through
 * the rim splits into a thin spectrum: prism dispersion. Each colour channel is displaced by its
 * own amount, worked out from its own index, and the three are recombined.
 *
 * The same normals light the rim: a crisp hairline brightest on the arc that faces the light
 * (top left), a fainter one where the light crosses the slab and exits (bottom right), and a
 * Schlick Fresnel term that makes the steep rim more mirror-like than the flat body.
 *
 * Refraction runs as an SVG filter inside backdrop-filter, which only Chromium supports.
 * Other browsers keep the frosted fallback from app/ribbon.css.
 */

// Cauchy coefficients. Crown glass has B near 0.004 um^2; this is more dispersive so the
// spectrum is visible on a rim a few pixels deep, while staying a fringe, not a rainbow.
const CAUCHY_A = 1.45;
const CAUCHY_B = 0.05;
const WAVELENGTH_UM = { r: 0.64, g: 0.54, b: 0.46 };
const indexAt = (um: number) => CAUCHY_A + CAUCHY_B / (um * um);
const N = { r: indexAt(WAVELENGTH_UM.r), g: indexAt(WAVELENGTH_UM.g), b: indexAt(WAVELENGTH_UM.b) };

/** Width of the curved rim, in CSS px. Everything further in is flat. */
export const RIM = 10;
/** Optical depth of the slab below the rim surface, in CSS px: how far a bent ray travels sideways. */
const DEPTH = 16;
/** Steepest tilt considered, so the very edge does not reach total grazing incidence. */
const MAX_INCIDENT = (84 * Math.PI) / 180;

/** Slope of the squircle rim at depth t (0 at the outer edge, 1 where the flat body begins). */
function slopeAt(t: number) {
  const u = 1 - t;
  const inner = 1 - u ** 3;
  if (inner <= 1e-6) return Math.tan(MAX_INCIDENT);
  // dz/dd for z = (1 - u^3)^(1/3), with u = 1 - d / RIM; scaled so the rim rises by DEPTH.
  const s = ((DEPTH / RIM) * u ** 2) / inner ** (2 / 3);
  return Math.min(s, Math.tan(MAX_INCIDENT));
}

/** Sideways travel of the line of sight at rim depth t, for refractive index n. */
function shift(t: number, n: number) {
  if (t >= 1) return 0;
  const incident = Math.atan(slopeAt(t));
  const bend = incident - Math.asin(Math.sin(incident) / n);
  return DEPTH * Math.tan(bend);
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

  // Each channel's displacement scale comes from its own peak shift; the map encodes green.
  const peak = { r: shift(0, N.r), g: shift(0, N.g), b: shift(0, N.b) };
  for (let i = 1; i <= 60; i++) {
    const t = i / 60;
    peak.r = Math.max(peak.r, shift(t, N.r));
    peak.g = Math.max(peak.g, shift(t, N.g));
    peak.b = Math.max(peak.b, shift(t, N.b));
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
      const i = (y * w + x) * 4;
      let mx = 0;
      let my = 0;
      const p = locate(x + 0.5, y + 0.5, w, h, r);
      if (p.depth >= 0 && p.depth < RIM) {
        const d = shift(p.depth / RIM, N.g);
        // The rim leans outward, so the line of sight bends inward.
        mx = -p.ox * d;
        my = -p.oy * d;
      }
      map.data[i] = Math.max(0, Math.min(255, Math.round(128 + (mx / span) * 255)));
      map.data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (my / span) * 255)));
      // Blue marks the rim: 1 across it, fading over the last 3px into the frosted body.
      map.data[i + 2] = p.depth < 0 ? 0 : Math.round(255 * Math.max(0, Math.min(1, (RIM - p.depth) / 3)));
      map.data[i + 3] = 255;
    }
  }
  mapCtx.putImageData(map, 0, 0);

  // 2. Reflections, at device resolution so the hairline stays crisp.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sw = Math.round(w * dpr);
  const sh = Math.round(h * dpr);
  const shineCanvas = document.createElement("canvas");
  shineCanvas.width = sw;
  shineCanvas.height = sh;
  const shineCtx = shineCanvas.getContext("2d");
  if (!shineCtx) return null;
  const shine = shineCtx.createImageData(sw, sh);

  // Light from the upper left, in the plane of the bar.
  const ll = Math.hypot(0.72, 0.69);
  const lx = -0.72 / ll;
  const ly = -0.69 / ll;
  const f0 = ((N.g - 1) / (N.g + 1)) ** 2;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const p = locate((x + 0.5) / dpr, (y + 0.5) / dpr, w, h, r);
      if (p.depth < 0 || p.depth >= RIM) continue;
      const t = p.depth / RIM;
      const s = slopeAt(t);
      const nz = 1 / Math.hypot(s, 1);
      const toward = p.ox * lx + p.oy * ly; // 1 where the rim faces the light
      const facing = Math.max(0, toward) ** 3;
      const away = Math.max(0, -toward) ** 3;

      // Hairline specular on the outermost device pixel or so.
      const line = Math.exp(-(((p.depth * dpr) / 1.1) ** 2));
      const edge = line * (0.08 + 0.9 * facing + 0.34 * away);
      // A second, softer catch just inside, where the rim turns: light crossing the slab.
      const inner = Math.exp(-(((p.depth - 2.2) / 1.1) ** 2)) * (0.1 * facing + 0.08 * away);
      // Fresnel: steep rim reflects more of the bright surroundings than the flat body.
      const fresnel = (f0 + (1 - f0) * (1 - nz) ** 5) * 0.16 * (0.25 + 0.75 * Math.max(facing, away * 0.6));

      const a = Math.min(1, edge + inner + fresnel);
      if (a <= 0.002) continue;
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

const RIM_ALPHA = "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0";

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
    // A zoom change on an ancestor (very wide screens) arrives as a window resize.
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
    };
  }, []);

  // A new id per size, so the browser re-reads the filter after a resize.
  const id = optics ? `${base}-${optics.w}x${optics.h}` : base;
  const live = refract && optics !== null;
  const glass = live ? `url(#${id})` : undefined;

  return (
    <div ref={ref} className={`liquid ${live ? "liquid-live" : ""} ${className}`} style={live ? { backdropFilter: glass, WebkitBackdropFilter: glass } : undefined}>
      {live && optics && (
        <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage href={optics.map} x="0" y="0" width={optics.w} height={optics.h} preserveAspectRatio="none" result="map" />
            {/* The flat body: a heavy frost, darkened, so the bar's own labels always win. */}
            <feGaussianBlur in="SourceGraphic" stdDeviation="12" edgeMode="duplicate" result="frosted" />
            <feComponentTransfer in="frosted" result="body">
              <feFuncR type="linear" slope="0.62" intercept="0.02" />
              <feFuncG type="linear" slope="0.62" intercept="0.02" />
              <feFuncB type="linear" slope="0.62" intercept="0.025" />
            </feComponentTransfer>
            {/* The rim stays nearly sharp, so its bending reads. */}
            <feGaussianBlur in="SourceGraphic" stdDeviation="0.5" edgeMode="duplicate" result="clear" />
            {/* One refraction per colour channel, each with its own index of refraction. */}
            <feDisplacementMap in="clear" in2="map" scale={optics.scale.r} xChannelSelector="R" yChannelSelector="G" result="bentR" />
            <feColorMatrix in="bentR" type="matrix" values={ONLY.r} result="red" />
            <feDisplacementMap in="clear" in2="map" scale={optics.scale.g} xChannelSelector="R" yChannelSelector="G" result="bentG" />
            <feColorMatrix in="bentG" type="matrix" values={ONLY.g} result="green" />
            <feDisplacementMap in="clear" in2="map" scale={optics.scale.b} xChannelSelector="R" yChannelSelector="G" result="bentB" />
            <feColorMatrix in="bentB" type="matrix" values={ONLY.b} result="blue" />
            <feBlend in="red" in2="green" mode="screen" result="redGreen" />
            <feBlend in="redGreen" in2="blue" mode="screen" result="bent" />
            <feColorMatrix in="map" type="matrix" values={RIM_ALPHA} result="rimMask" />
            <feComposite in="bent" in2="rimMask" operator="in" result="rim" />
            <feComposite in="rim" in2="body" operator="over" />
          </filter>
        </svg>
      )}
      {optics && <span aria-hidden className="liquid-shine" style={{ backgroundImage: `url(${optics.shine})` }} />}
      {children}
    </div>
  );
}
