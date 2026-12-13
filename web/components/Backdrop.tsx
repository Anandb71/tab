"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

// Light falling from above the page through something that moves slowly, like water or cloth.
// Folded noise gives the veil; it is brightest behind the header and gone by mid screen.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2((uv.x - 0.5) * uRes.x / uRes.y, uv.y);
  float t = uTime * 0.03;
  vec2 q = vec2(fbm(p * 1.1 + vec2(0.0, t)), fbm(p * 1.1 + vec2(5.2, -t * 0.8)));
  vec2 r = vec2(fbm(p * 1.5 + 2.4 * q + vec2(1.7, 9.2) + t * 0.6), fbm(p * 1.5 + 2.4 * q + vec2(8.3, 2.8) - t * 0.5));
  float f = fbm(p * 1.25 + 2.2 * r);

  float fall = smoothstep(0.42, 1.04, uv.y);
  float veil = pow(f, 2.4) * fall * fall;
  float source = exp(-pow((1.03 - uv.y) * 3.4, 2.0)) * exp(-pow((uv.x - 0.5 + 0.07 * sin(t * 1.3)) * 1.5, 2.0));
  float lum = veil * 0.62 + source * 0.2 * (0.55 + 0.9 * f);

  lum += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0;
  gl_FragColor = vec4(vec3(0.9, 0.93, 1.0) * max(lum, 0.0), 1.0);
}`;

/**
 * The page background: one soft light overhead, moving slowly. Monochrome, no stars.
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
      canvas.style.background = "radial-gradient(120% 60% at 50% -10%, rgb(210 218 235 / 0.22), transparent 70%)";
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
