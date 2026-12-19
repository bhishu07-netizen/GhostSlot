import React, { useEffect, useRef, useState } from "react";
import { LOGO_SRC } from "./BrandMark";

// The GhostSlot ghost, drawn in a fragment shader (no images, no library).
// Mint dots orbiting the ghost are the rooms that are free right now.
const FRAG = `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uPtr;
uniform float uFree;    // free rooms (0..8)
uniform float uBooked;  // 1 while you hold a room

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }

float ghost(vec2 p, float t){
  float head = length(p - vec2(0.0, 0.08)) - 0.30;
  float wave = 0.034 * sin(p.x * 21.0 + t * 3.6) + 0.018 * sin(p.x * 8.0 - t * 2.1);
  float body = sdBox(p - vec2(0.0, -0.13), vec2(0.30, 0.21));
  body = max(body, (-0.36 + wave) - p.y);
  return smin(head, body, 0.06);
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;
  vec2 p = uv * 1.3;
  p -= vec2(uPtr.x * 0.05, -uPtr.y * 0.035);
  p.y -= 0.035 * sin(t * 1.15);
  float a = 0.06 * sin(t * 0.7); p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;

  vec3 violet = vec3(0.545, 0.361, 0.965);
  vec3 lav = vec3(0.77, 0.71, 0.99);
  vec3 mint = vec3(0.24, 0.86, 0.59);

  float d = ghost(p, t);
  float fill = smoothstep(0.004, -0.004, d);

  // body: lavender-white with a drifting violet ectoplasm inside
  float wisp = fbm(p * 3.2 + vec2(0.0, -t * 0.35));
  vec3 body = mix(vec3(0.97, 0.95, 1.0), lav, smoothstep(0.25, -0.4, p.y));
  body = mix(body, violet, smoothstep(0.55, 0.85, wisp) * 0.45);
  body += vec3(1.0) * smoothstep(-0.02, 0.0, d) * 0.25;

  // eyes that blink now and then
  float blink = step(0.965, fract(t * 0.23)) ;
  vec2 ey = vec2(1.0, 0.72 + blink * 6.0);
  float eyes = min(length((p - vec2(-0.105, 0.105)) * ey) - 0.045, length((p - vec2(0.105, 0.105)) * ey) - 0.045);
  body = mix(body, vec3(0.05, 0.03, 0.12), smoothstep(0.004, -0.004, eyes));

  vec3 col = body * fill;
  float glow = exp(-max(d, 0.0) * 8.5) * 0.55 + exp(-max(d, 0.0) * 28.0) * 0.45;
  col += violet * glow * (1.0 - fill) * (0.9 + uBooked * 0.6);

  // trail of ectoplasm below the hem
  float trail = fbm(vec2(p.x * 4.0, p.y * 2.2 + t * 0.6)) * smoothstep(-0.9, -0.38, p.y) * smoothstep(-0.36, -0.5, p.y) * smoothstep(0.42, 0.0, abs(p.x));
  col += lav * trail * 0.35 * (1.0 - fill);

  // orbiting rooms: mint = free now, dim violet = taken
  float dots = 0.0; vec3 dcol = vec3(0.0);
  for (int i = 0; i < 8; i++){
    float fi = float(i);
    float ang = t * 0.35 + fi * 0.7854;
    vec2 pos = vec2(cos(ang) * 0.66, sin(ang) * 0.17 - 0.06);
    float behind = step(0.0, sin(ang)) * fill;
    float b = exp(-length(p - pos) * 55.0) * (1.0 - behind * 0.9);
    float isFree = step(fi + 0.5, uFree);
    dcol += mix(violet * 0.55, mint, isFree) * b * (0.8 + isFree * 0.9);
    dots += b;
  }
  float ring = exp(-abs(length((p - vec2(0.0, -0.06)) * vec2(1.0, 3.9)) - 0.66) * 70.0) * 0.12;
  col += dcol + lav * ring;

  float alpha = clamp(fill + glow * (1.0 - fill) + trail * 0.35 + dots + ring, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}`;

const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

export default function GhostCanvas({ free = 0, booked = false, className = "" }) {
  const ref = useRef(null);
  const live = useRef({ free, booked });
  const [failed, setFailed] = useState(false);
  live.current = { free, booked };

  useEffect(() => {
    const c = ref.current;
    const gl = c && c.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: false });
    if (!gl) { setFailed(true); return undefined; }
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { setFailed(true); return undefined; }
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setFailed(true); return undefined; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(["uTime", "uRes", "uPtr", "uFree", "uBooked"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    const resize = () => {
      const r = c.getBoundingClientRect(); const d = Math.min(window.devicePixelRatio || 1, 1.5) * 0.8;
      c.width = Math.max(2, Math.round(r.width * d)); c.height = Math.max(2, Math.round(r.height * d));
      gl.viewport(0, 0, c.width, c.height);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(c);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tx = 0, ty = 0, px = 0, py = 0, shownFree = 0, time = 0, last = performance.now(), raf = 0;
    const move = (e) => { tx = (e.clientX / window.innerWidth) * 2 - 1; ty = (e.clientY / window.innerHeight) * 2 - 1; };
    window.addEventListener("pointermove", move, { passive: true });
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt * (reduce ? 0.08 : 1);
      px += (tx - px) * 0.04; py += (ty - py) * 0.04;
      shownFree += (live.current.free - shownFree) * 0.05;
      gl.uniform1f(u.uTime, time); gl.uniform2f(u.uRes, c.width, c.height); gl.uniform2f(u.uPtr, px, py);
      gl.uniform1f(u.uFree, shownFree); gl.uniform1f(u.uBooked, live.current.booked ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointermove", move); };
  }, []);

  if (failed) {
    return <div className={`gx-ghost-fallback ${className}`} aria-hidden="true"><img src={LOGO_SRC} alt="" width="180" height="180" /></div>;
  }
  return <canvas ref={ref} className={`gx-ghost ${className}`} aria-hidden="true" />;
}
