"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

// Dark silk lit from above, slightly right of centre.
// A warped height field of large soft folds is shaded as a surface: its normal is taken
// from the field's slope, a key light gives diffuse form and a tight specular sheen on the
// crests, and troughs fall to black. The result is then confined to a light pool at the
// top of the page so the lower page stays dark enough for text.
// Output is written straight to an opaque canvas (alpha:false, no blending, no gamma
// step), so the 8-bit value on screen is exactly lum * 255: brightness is deterministic.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float field(vec2 q, float t){
  q += 0.38 * vec2(sin(q.y * 1.25 + t * 0.71), sin(q.x * 1.05 - t * 0.53));
  q += 0.17 * vec2(sin(q.y * 2.3 - t * 0.47 + 1.3), sin(q.x * 1.9 + t * 0.41 + 2.1));
  return 0.62 * sin(q.x * 2.1 + q.y * 0.85 + t * 0.83)
       + 0.40 * sin(-q.x * 0.75 + q.y * 1.95 - t * 0.61 + 1.7)
       + 0.14 * sin(q.x * 3.9 - q.y * 1.4 + t * 1.07 + 0.4);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float m = min(uRes.x, uRes.y);
  // Fold space in units of the shorter side, so folds keep their shape on any screen.
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  float t = uTime * 0.13;

  vec2 q = p * 4.2;
  float e = 0.004;
  float h  = field(q, t);
  float hx = field(q + vec2(e, 0.0), t);
  float hy = field(q + vec2(0.0, e), t);
  vec3 n = normalize(vec3(-(hx - h) / e * 0.8, -(hy - h) / e * 0.8, 1.0));

  // Grazing key light from above right: slopes facing it catch light, the rest fall dark.
  vec3 L = normalize(vec3(-0.3, 0.9, 0.38));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, H), 0.0), 18.0);
  float crest = smoothstep(-1.1, 1.0, h);
  float lit = smoothstep(0.12, 0.72, diff);
  float fold = clamp(0.04 + 0.85 * lit * (0.45 + 0.55 * crest) + 0.4 * spec * crest, 0.0, 1.0);

  // Light pool: a placed source above the page, a little right of centre, breathing slowly.
  float d = 1.0 - uv.y;
  float hxo = (gl_FragCoord.x - (0.57 + 0.05 * sin(uTime * 0.05)) * uRes.x) / max(uRes.x, 1.2 * uRes.y);
  float side = exp(-hxo * hxo * 4.5);
  float core = exp(-d * d / 0.06) * (0.5 + 0.5 * side);
  float tail = 0.35 * exp(-d * 4.0) * (0.6 + 0.4 * side);
  float breathe = 0.9 + 0.1 * sin(uTime * 0.21);
  float lum = 0.52 * fold * (core + tail) / 1.35 * breathe;
  // Soft shoulder: crests top out near 0.31, so text over the light stays readable.
  lum = lum / (1.0 + 0.9 * lum);

  // Triangular dither, about one 8-bit step, kills banding in the long falloff.
  float r = hash(gl_FragCoord.xy + fract(uTime * 7.0)) + hash(gl_FragCoord.yx * 1.37 + fract(uTime * 3.0)) - 1.0;
  lum += r / 255.0;
  gl_FragColor = vec4(vec3(0.882, 0.910, 0.961) * max(lum, 0.0), 1.0);
}`;

const FALLBACK =
  "radial-gradient(70% 35% at 57% -4%, rgb(225 232 245 / 0.22), rgb(225 232 245 / 0.05) 55%, transparent 85%), #000";

/**
 * The page background: dark silk lit from above, folding slowly. Monochrome, no stars.
 * Holds a single frame when the user prefers reduced motion, and falls back to a
 * still gradient when WebGL is unavailable.
 */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      canvas.style.background = FALLBACK;
      return;
    }

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      canvas.style.background = FALLBACK;
      return;
    }
    gl.useProgram(prog);
    gl.disable(gl.BLEND);
    gl.disable(gl.DITHER);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The light is soft, so it is drawn at a fraction of the screen and scaled up.
    // Capped in pixels so a 4K screen costs no more than a laptop.
    let raf = 0;
    let last = 0;
    const t0 = performance.now();

    const draw = () => {
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      const density = Math.min(0.5, 900 / Math.max(cw, ch, 1));
      const w = Math.max(1, Math.floor(cw * density));
      const h = Math.max(1, Math.floor(ch * density));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, still ? 40 : (performance.now() - t0) / 1000 + 40);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      // Thirty frames a second is plenty for something this slow.
      if (now - last > 32) {
        last = now;
        draw();
      }
      if (!still && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(raf);
      draw();
      if (!still && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    document.addEventListener("visibilitychange", restart);
    restart();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden bg-black">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
