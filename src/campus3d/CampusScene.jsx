// ─────────────────────────────────────────────────────────────────────────────
// CampusScene: the hero of GhostSlot. A real 3D campus drawn with Canvas 2D
// and our own projection (no WebGL, no libraries), so it runs anywhere.
//
// Each of the app's rooms is a real window in its block. A window glows amber
// while that room is free right now, your booked room pulses white, and the
// best pick gets a thin beacon and a label. A small ghost drifts toward it.
//
// Props
//   rooms: [{ id, block, floor, pos?, capacity?, free, closed?, mine?, best?, label?, note? }]
//          block/floor/pos as in App.jsx's room list; free/closed from the
//          app's own status logic; label/note are shown on the beacon.
//   label: accessible description of what the scene shows.
//   reserveRight: on wide screens keep the campus clear of the right-hand dock.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useRef } from "react";
import { buildCampus, assignRooms, makeCamera, frameFor, DEFAULT_YAW, DEFAULT_PITCH, easeOutCubic } from "./scene.js";
import { drawScene } from "./render.js";

const CAMPUS = buildCampus();
const ORDER = new Map(CAMPUS.buildings.map((b, i) => [b, i]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default function CampusScene({ rooms = [], label = "3D view of the campus", reserveRight = true, className = "" }) {
  const canvasRef = useRef(null);
  const live = useRef({ wins: new Map(), state: new Map() });
  const redraw = useRef(() => {});

  const layoutKey = rooms.map((r) => `${r.id}:${r.block}:${r.floor}:${r.capacity || ""}`).join("|");
  const wins = useMemo(() => assignRooms(CAMPUS, rooms), [layoutKey]);
  live.current.wins = wins;
  live.current.state = new Map(rooms.map((r) => [r.id, r]));

  // New data: paint it (matters when the loop is paused or motion is reduced).
  useEffect(() => { redraw.current(); });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return undefined;

    const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    let reduce = !!(mq && mq.matches);
    let W = 1, H = 1, dpr = 1, narrow = false, frame = frameFor(1, 1, CAMPUS);
    let raf = 0, visible = !document.hidden, onscreen = true;
    let last = performance.now();
    let t = reduce ? 12 : 0;
    const input = { yaw: 0, pitch: 0, vyaw: 0, px: 0, py: 0, tpx: 0, tpy: 0, drag: null };
    const ghost = { x: -620, y: 300, z: 160, vx: 0, alpha: 0 };

    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      // Cap at 2x, and keep very large canvases under ~4.5 megapixels.
      dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4.5e6 / (W * H))));
      const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      narrow = W < 760;
      frame = frameFor(W, H, CAMPUS, { narrow, reserveRight });
    }

    // Where the ghost wants to be: just in front of the best pick's window,
    // a little above it. With no pick it idles over the middle of campus.
    function ghostTarget() {
      for (const [id, st] of live.current.state) {
        if (!st.best) continue;
        const list = live.current.wins.get(id);
        if (!list || !list.length) continue;
        const { building, index } = list[Math.floor(list.length / 2)];
        const w = building.windows[index];
        const n = building.walls[w.wall].n;
        return [w.center[0] + n[0] * 46 - n[2] * 26, w.center[1] + 34, w.center[2] + n[2] * 46 + n[0] * 26];
      }
      return [Math.sin(t * 0.18) * 140, CAMPUS.maxH + 50, Math.cos(t * 0.18) * 70];
    }

    function render(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!reduce) t += dt;

      input.px += (input.tpx - input.px) * Math.min(1, dt * 2.5);
      input.py += (input.tpy - input.py) * Math.min(1, dt * 2.5);
      if (!input.drag && !reduce) {
        input.yaw = clamp(input.yaw + input.vyaw * dt * 60, -1, 1);
        input.vyaw *= Math.pow(0.03, dt);
      }
      const sway = reduce ? 0 : 0.24 * Math.sin(t * 0.07);
      const yaw = clamp(DEFAULT_YAW + sway + input.yaw + input.px * 0.06, DEFAULT_YAW - 1.05, DEFAULT_YAW + 1.05);
      const pitch = clamp(DEFAULT_PITCH + input.pitch + input.py * 0.03, 0.24, 0.92);
      const cam = makeCamera({ yaw, pitch, dist: frame.dist, f: frame.f, cx: frame.cx, cy: frame.cy, target: [0, 46, 0] });

      const [gx, gy, gz] = ghostTarget();
      const k = reduce ? 1 : 1 - Math.exp(-dt * 0.6);
      const ox = ghost.x;
      ghost.x += (gx - ghost.x) * k; ghost.y += (gy - ghost.y) * k; ghost.z += (gz - ghost.z) * k;
      ghost.vx += ((dt > 0 ? (ghost.x - ox) / dt : 0) - ghost.vx) * Math.min(1, dt * 3);
      ghost.alpha = reduce ? 1 : clamp((t - 0.9) / 1.2, 0, 1);
      const shownGhost = ghost.alpha > 0 ? {
        x: ghost.x + (reduce ? 0 : Math.sin(t * 0.5) * 10),
        y: ghost.y + (reduce ? 0 : Math.sin(t * 1.6) * 4),
        z: ghost.z + (reduce ? 0 : Math.cos(t * 0.42) * 8),
        vx: ghost.vx, alpha: ghost.alpha,
      } : null;

      const rise = reduce ? null : (b) => easeOutCubic((t - 0.1 - ORDER.get(b) * 0.11) / 1.25);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(ctx, CAMPUS, { cam, W, H, t, rise, narrow, labels: true, topInset: narrow ? 66 : 86 },
        { wins: live.current.wins, state: live.current.state, ghost: shownGhost });
    }

    const running = () => !reduce && visible && onscreen;
    function loop(now) {
      raf = 0;
      render(now);
      if (running()) raf = requestAnimationFrame(loop);
    }
    function wake() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
    // Paint at least once (static mode), or keep the loop going.
    redraw.current = () => { if (onscreen && visible) wake(); };

    resize();
    wake();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { resize(); redraw.current(); }) : null;
    ro && ro.observe(canvas);
    const onWinResize = () => { resize(); redraw.current(); };
    if (!ro) window.addEventListener("resize", onWinResize);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { onscreen = e.isIntersecting; if (onscreen) wake(); }, { threshold: 0 })
      : null;
    io && io.observe(canvas);
    const onVis = () => { visible = !document.hidden; if (visible) wake(); };
    document.addEventListener("visibilitychange", onVis);
    const onMq = (e) => { reduce = e.matches; if (reduce) t = 12; wake(); };
    mq && (mq.addEventListener ? mq.addEventListener("change", onMq) : mq.addListener(onMq));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => redraw.current()).catch(() => {});

    // Drag to turn the campus. Vertical drags on touch still scroll the page
    // (touch-action: pan-y in CSS), so only sideways swipes turn it there.
    const down = (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      input.drag = { x: e.clientX, y: e.clientY };
      input.vyaw = 0;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("is-dragging");
    };
    const move = (e) => {
      if (!input.drag) return;
      const dx = e.clientX - input.drag.x, dy = e.clientY - input.drag.y;
      input.drag = { x: e.clientX, y: e.clientY };
      input.yaw = clamp(input.yaw + dx * 0.0055, -1, 1);
      input.vyaw = dx * 0.0055;
      input.pitch = clamp(input.pitch + dy * 0.0028, -0.2, 0.45);
      if (reduce) wake();
    };
    const up = (e) => {
      input.drag = null;
      canvas.releasePointerCapture && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId) && canvas.releasePointerCapture(e.pointerId);
      canvas.classList.remove("is-dragging");
    };
    // Gentle parallax from the mouse anywhere on the page.
    const hover = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      input.tpx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      input.tpy = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    window.addEventListener("pointermove", hover, { passive: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      redraw.current = () => {};
      ro && ro.disconnect();
      io && io.disconnect();
      if (!ro) window.removeEventListener("resize", onWinResize);
      document.removeEventListener("visibilitychange", onVis);
      mq && (mq.removeEventListener ? mq.removeEventListener("change", onMq) : mq.removeListener(onMq));
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      window.removeEventListener("pointermove", hover);
    };
  }, [reserveRight]);

  return <canvas ref={canvasRef} className={`cs-canvas ${className}`} role="img" aria-label={label} />;
}
