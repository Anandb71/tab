"use client";

import { useEffect, useRef } from "react";

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

// Liquid chrome: a domain-warped field read as polished metal. Monochrome on purpose.
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uScale;
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  vec2 q = uv * uScale;
  for (float i = 1.0; i < 7.0; i++) {
    q.x += 0.42 / i * cos(i * 2.1 * q.y + uTime * 0.31 + 0.4 * i);
    q.y += 0.42 / i * cos(i * 1.6 * q.x + uTime * 0.23 + 1.9 * i);
  }
  float band = 0.5 + 0.5 * sin(2.6 * (q.x + q.y));
  float glint = pow(abs(sin(5.0 * q.x - 3.4 * q.y)), 9.0);
  vec3 lo = vec3(0.015, 0.016, 0.018);
  vec3 hi = vec3(0.80, 0.82, 0.86);
  vec3 col = mix(lo, hi, smoothstep(0.08, 0.96, band));
  col += glint * 0.42;
  col *= 1.0 - 0.25 * smoothstep(0.2, 1.3, length(uv));
  gl_FragColor = vec4(col, 1.0);
}`;

interface Props {
  className?: string;
  /** Pattern size: larger numbers give finer ripples. */
  scale?: number;
  /** Flow speed multiplier. 0 holds a still frame. */
  speed?: number;
}

/**
 * A canvas of flowing chrome. Falls back to a static metal gradient when WebGL
 * is unavailable, and holds a single frame when the user prefers reduced motion.
 */
export function Chrome({ className, scale = 1.5, speed = 1 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) {
      canvas.style.background = "linear-gradient(120deg,#2a2c30,#d9dce1 28%,#6f747c 46%,#f4f5f7 60%,#8b9098 78%,#1b1c1f)";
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
    const uScale = gl.getUniformLocation(prog, "uScale");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || speed === 0;
    // Chrome is soft by nature, so render below native resolution and let the browser scale it.
    const density = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;

    let raf = 0;
    let visible = true;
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
      gl.uniform1f(uScale, scale);
      gl.uniform1f(uTime, still ? 4.0 : ((performance.now() - t0) / 1000) * speed + 4.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = () => {
      draw();
      if (!still && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(raf);
      loop();
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) restart();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    document.addEventListener("visibilitychange", restart);
    loop();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, [scale, speed]);

  return <canvas ref={ref} aria-hidden className={className} />;
}
