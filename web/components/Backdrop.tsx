"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

// A sheet of dark silk lit from above and slightly right of centre. Folds are layered
// sines in a slowly warped space (no lattice noise, so nothing repeats or crawls).
// Light falls off with distance from the source; a broad secondary fold drifts across.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  // Fold space is scaled by the shorter side so folds keep their shape on any screen.
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime * 0.05;

  vec2 q = p * 1.15;
  q += 0.42 * vec2(sin(q.y * 1.6 + t * 1.3), sin(q.x * 1.2 - t * 1.0));
  q += 0.22 * vec2(sin(q.y * 2.7 - t * 0.9 + 1.3), sin(q.x * 2.1 + t * 0.8 + 2.1));

  // Two families of folds crossing at a shallow angle; pow sharpens crests into sheen.
  float f1 = 0.5 + 0.5 * sin(q.x * 2.3 + q.y * 1.1 + t * 2.2);
  float f2 = 0.5 + 0.5 * sin(-q.x * 1.2 + q.y * 2.4 - t * 1.6 + 1.7);
  float silk = 0.55 * pow(f1, 1.7) + 0.45 * pow(f2, 2.4);
  silk = 0.08 + 0.92 * silk;

  // Light source above the page, slightly right of centre, drifting a little.
  vec2 src = vec2(0.58 + 0.04 * sin(t * 0.7), 1.12);
  vec2 d = (uv - src) * vec2(min(aspect, 1.6) * 0.55, 1.45);
  float r = length(d);
  float key = exp(-r * r * 5.0);
  float tail = exp(-r * 3.2);

  // A broad secondary fold of light travelling slowly across the page.
  float sx = p.x - 0.9 * sin(t * 0.55) + 0.35 * p.y;
  float sweep = exp(-sx * sx * 3.5) * smoothstep(-0.2, 1.0, uv.y);

  float lum = key * (0.06 + 0.30 * silk)
            + tail * 0.07 * silk
            + sweep * 0.075 * silk * (0.4 + 0.6 * uv.y);

  lum *= 1.9;

  // Triangular dither, about one 8-bit step, kills banding in the long falloff.
  float n = hash(gl_FragCoord.xy + fract(uTime * 7.0)) + hash(gl_FragCoord.yx * 1.37 + fract(uTime * 3.0)) - 1.0;
  lum += n / 255.0;
  gl_FragColor = vec4(vec3(0.882, 0.910, 0.961) * max(lum, 0.0), 1.0);
}`;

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
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) {
      canvas.style.background =
        "radial-gradient(90% 55% at 58% -8%, rgb(225 232 245 / 0.28), rgb(225 232 245 / 0.06) 55%, transparent 80%), #000";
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
      canvas.style.background =
        "radial-gradient(90% 55% at 58% -8%, rgb(225 232 245 / 0.28), rgb(225 232 245 / 0.06) 55%, transparent 80%), #000";
      return;
    }
    gl.useProgram(prog);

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
    const density = 0.4;
    let raf = 0;
    let last = 0;
    const t0 = performance.now();

    const draw = () => {
      const w = Math.max(1, Math.floor(canvas.clientWidth * density));
      const h = Math.max(1, Math.floor(canvas.clientHeight * density));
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
