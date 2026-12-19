// ─────────────────────────────────────────────────────────────────────────────
// Draws one frame of the campus with the Canvas 2D API. No DOM access here:
// CampusScene.jsx owns the canvas, timing and input, this only paints.
// ─────────────────────────────────────────────────────────────────────────────
import { project, faceVisible, paintOrder, lambert, hexToRgb, mix, rgba, rng, FLOOR_H } from "./scene.js";

const BG = hexToRgb("#07090D");
const WALL = hexToRgb("#161D26");
const WALL_LIT = hexToRgb("#2C3746");
const CTX_WALL = hexToRgb("#0F141A");
const ROOF = hexToRgb("#1B222C");
const AMBER = hexToRgb("#FFB547");
const AMBER_HOT = hexToRgb("#FFE2A8");
const MOON = hexToRgb("#EEF0F3");
const WIN_DARK = "rgba(6,8,12,0.92)";
const WIN_AMB1 = "rgba(58,68,82,0.55)";
const WIN_AMB2 = "rgba(92,104,120,0.55)";
const WIN_BUSY = "rgba(104,116,132,0.75)";
const WIN_CLOSED = "rgba(10,13,18,0.95)";

const STARS = (() => { const r = rng(7); return Array.from({ length: 46 }, () => ({ x: r(), y: r() * 0.55, a: 0.08 + r() * 0.28, s: r() < 0.15 ? 1.3 : 0.8 })); })();

const P = () => ({ x: 0, y: 0, depth: 0, s: 0, ok: false });
const tmp = [P(), P(), P(), P()];

function poly(ctx, pts) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
const fogOf = (depth, cam) => Math.min(0.75, Math.max(0, (depth - cam.dist * 0.82) / (cam.dist * 0.75)));

// ── the ghost ───────────────────────────────────────────────────────────────
export function drawGhost(ctx, x, y, r, t, tilt = 0, alpha = 1) {
  if (r < 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.globalAlpha = alpha;
  // soft halo
  const halo = ctx.createRadialGradient(0, r * 0.2, r * 0.3, 0, r * 0.2, r * 3.2);
  halo.addColorStop(0, "rgba(238,240,243,0.22)");
  halo.addColorStop(1, "rgba(238,240,243,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, r * 0.2, r * 3.2, 0, Math.PI * 2); ctx.fill();
  // body: dome, straight sides, a three-scallop hem that ripples
  const hem = r * 1.28;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.arc(0, 0, r, Math.PI, 0, false);
  ctx.lineTo(r, hem);
  const n = 3, w = (2 * r) / n;
  for (let i = 0; i < n; i++) {
    const x0 = r - i * w, xm = x0 - w / 2, x1 = x0 - w;
    const wob = Math.sin(t * 3.2 + i * 1.7) * r * 0.08;
    ctx.quadraticCurveTo(x0 - w * 0.05, hem + r * 0.26 + wob, xm, hem + wob * 0.4);
    ctx.quadraticCurveTo(x1 + w * 0.05, hem - r * 0.26 + wob, x1, hem);
  }
  ctx.lineTo(-r, 0);
  ctx.closePath();
  const body = ctx.createLinearGradient(0, -r, 0, hem + r * 0.3);
  body.addColorStop(0, "rgba(246,247,249,0.98)");
  body.addColorStop(0.7, "rgba(222,226,232,0.94)");
  body.addColorStop(1, "rgba(200,206,215,0.7)");
  ctx.fillStyle = body;
  ctx.fill();
  // eyes, with a blink every few seconds
  const blink = (t % 4.6) < 0.12 ? 0.15 : 1;
  ctx.fillStyle = "#0B0E13";
  for (const ex of [-0.36, 0.36]) {
    ctx.beginPath();
    ctx.ellipse(ex * r, -0.02 * r, 0.12 * r, 0.18 * r * blink, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── the frame ───────────────────────────────────────────────────────────────
// view: { cam, W, H, t, rise(b) → 0..1, labels, narrow }
// live: { wins: Map(roomId → [{building,index}]), state: Map(roomId → {...}), ghost }
export function drawScene(ctx, campus, view, live) {
  const { cam, W, H, t } = view;
  ctx.clearRect(0, 0, W, H);

  // sky: faint moonlit haze around the campus, a few stars
  const horizon = project(cam, 0, 0, -1800, tmp[0]);
  const hy = horizon.ok ? horizon.y : H * 0.2;
  const haze = ctx.createRadialGradient(cam.cx, cam.cy, 10, cam.cx, cam.cy, Math.max(W, H) * 0.75);
  haze.addColorStop(0, "rgba(120,140,170,0.07)");
  haze.addColorStop(0.55, "rgba(60,72,90,0.03)");
  haze.addColorStop(1, "rgba(7,9,13,0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, H);
  for (const s of STARS) {
    const sy = s.y * hy;
    if (sy > hy - 6) continue;
    ctx.fillStyle = `rgba(238,240,243,${s.a * (view.narrow ? 0.7 : 1)})`;
    ctx.fillRect(s.x * W, sy, s.s, s.s);
  }

  // ground pool: a soft disc of moonlight on the ground under the campus
  const ringR = campus.radius * 1.55;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = project(cam, Math.cos(a) * ringR, 0, Math.sin(a) * ringR, tmp[0]);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  const c0 = project(cam, 0, 0, 0, tmp[1]);
  const pool = ctx.createRadialGradient(c0.x, c0.y, 0, c0.x, c0.y, ringR * c0.s * 1.05);
  pool.addColorStop(0, "rgba(22,28,36,0.95)");
  pool.addColorStop(0.6, "rgba(14,18,24,0.7)");
  pool.addColorStop(1, "rgba(7,9,13,0)");
  ctx.fillStyle = pool;
  ctx.fill();

  // ground grid, faded by distance from the centre (batched by alpha band)
  const G = 40, EXT = 880, SEG = 22, BANDS = 6;
  const bands = Array.from({ length: BANDS }, () => []);
  const pushSeg = (ax, az, bx, bz) => {
    const r = Math.hypot((ax + bx) / 2, (az + bz) / 2) / EXT;
    if (r >= 1) return;
    const fade = Math.pow(1 - r, 1.7);
    const band = Math.min(BANDS - 1, Math.floor(fade * BANDS));
    const p = project(cam, ax, 0, az, tmp[0]), q = project(cam, bx, 0, bz, tmp[1]);
    if (!p.ok || !q.ok) return;
    bands[band].push(p.x, p.y, q.x, q.y);
  };
  for (let g = -EXT; g <= EXT; g += G) {
    for (let k = 0; k < SEG; k++) {
      const a = -EXT + (k * 2 * EXT) / SEG, b = -EXT + ((k + 1) * 2 * EXT) / SEG;
      pushSeg(g, a, g, b);
      pushSeg(a, g, b, g);
    }
  }
  ctx.lineWidth = 1;
  bands.forEach((segs, i) => {
    if (!segs.length) return;
    ctx.strokeStyle = `rgba(160,175,195,${0.018 + (i / BANDS) * 0.07})`;
    ctx.beginPath();
    for (let j = 0; j < segs.length; j += 4) { ctx.moveTo(segs[j], segs[j + 1]); ctx.lineTo(segs[j + 2], segs[j + 3]); }
    ctx.stroke();
  });

  // roads and open grounds, very quiet
  const quad = (x0, z0, x1, z1) => [project(cam, x0, 0.2, z0, P()), project(cam, x1, 0.2, z0, P()), project(cam, x1, 0.2, z1, P()), project(cam, x0, 0.2, z1, P())];
  ctx.fillStyle = "rgba(170,185,205,0.035)";
  for (const r of campus.roads) { const q = quad(r.x0, r.z0, r.x1, r.z1); if (q.every((p) => p.ok)) { ctx.beginPath(); poly(ctx, q); ctx.fill(); } }
  ctx.strokeStyle = "rgba(170,185,205,0.09)";
  ctx.setLineDash?.([4, 5]);
  for (const f of campus.flats) { const q = quad(f.x0, f.z0, f.x1, f.z1); if (q.every((p) => p.ok)) { ctx.beginPath(); poly(ctx, q); ctx.stroke(); } }
  ctx.setLineDash?.([]);

  // the ghost's shadow on the ground
  if (live.ghost) {
    const g = live.ghost;
    const sp = project(cam, g.x, 0, g.z, tmp[2]);
    if (sp.ok) {
      const rr = 22 * sp.s;
      const sh = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, rr * 1.6);
      sh.addColorStop(0, "rgba(0,0,0,0.45)");
      sh.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, rr * 1.6, rr * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // buildings, far to near
  const overlay = { best: null, mine: [], labels: [] };
  const roomByWindow = new Map();
  for (const [id, wins] of live.wins) for (const w of wins) roomByWindow.set(w.building.id + ":" + w.index, id);

  for (const b of paintOrder(cam, campus.buildings)) {
    const k = view.rise ? view.rise(b) : 1;
    if (k <= 0.001) continue;
    const h = b.h * k;
    const isMain = b.kind === "main";
    const visibleWalls = [];
    b.walls.forEach((w, wi) => {
      const mid = [(w.a[0] + w.b[0]) / 2, h / 2, (w.a[1] + w.b[1]) / 2];
      if (faceVisible(cam, w.n, mid)) visibleWalls.push(wi);
    });

    for (const wi of visibleWalls) {
      const w = b.walls[wi];
      const a0 = project(cam, w.a[0], 0, w.a[1], P()), b0 = project(cam, w.b[0], 0, w.b[1], P());
      const b1 = project(cam, w.b[0], h, w.b[1], P()), a1 = project(cam, w.a[0], h, w.a[1], P());
      if (!a0.ok || !b0.ok || !a1.ok || !b1.ok) continue;
      const fog = fogOf((a0.depth + b0.depth) / 2, cam);
      const base = mix(isMain ? WALL : CTX_WALL, isMain ? WALL_LIT : WALL, lambert(w.n));
      const top = mix(base, BG, fog * 0.6);
      const bottom = mix(mix(base, BG, 0.45), BG, fog * 0.6);
      const gx0 = (a1.x + b1.x) / 2, gy0 = (a1.y + b1.y) / 2, gx1 = (a0.x + b0.x) / 2, gy1 = (a0.y + b0.y) / 2;
      const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
      grad.addColorStop(0, rgba(top)); grad.addColorStop(1, rgba(bottom));
      ctx.fillStyle = grad;
      ctx.beginPath(); poly(ctx, [a0, b0, b1, a1]); ctx.fill();

      if (!isMain) continue;
      // floor slabs
      ctx.strokeStyle = "rgba(238,240,243,0.035)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let f = 1; f < b.floors; f++) {
        const y = f * FLOOR_H; if (y >= h) break;
        const p = project(cam, w.a[0], y, w.a[1], tmp[0]), q = project(cam, w.b[0], y, w.b[1], tmp[1]);
        ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      // corner edges
      ctx.strokeStyle = "rgba(238,240,243,0.06)";
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b1.x, b1.y); ctx.stroke();

      // windows: batch the plain ones, keep room windows for later
      const dark = [], amb1 = [], amb2 = [];
      const lit = [];
      b.windows.forEach((win, idx) => {
        if (win.wall !== wi || win.corners[2][1] > h + 0.01) return;
        const room = roomByWindow.get(b.id + ":" + idx);
        const q = win.corners.map((c, i) => project(cam, c[0], c[1], c[2], tmp[i]));
        const pts = q.map((p) => [p.x, p.y]);
        if (room) { lit.push({ room, pts, win }); return; }
        (win.ambient === 2 ? amb2 : win.ambient === 1 ? amb1 : dark).push(pts);
      });
      const fillBatch = (list, style) => {
        if (!list.length) return;
        ctx.fillStyle = style; ctx.beginPath();
        for (const pts of list) { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
        ctx.fill();
      };
      fillBatch(dark, WIN_DARK); fillBatch(amb1, WIN_AMB1); fillBatch(amb2, WIN_AMB2);

      for (const { room, pts, win } of lit) {
        const st = live.state.get(room) || {};
        const phase = (win.col * 0.7 + win.floor) % 6.28;
        let fill;
        if (st.mine) fill = rgba(MOON, 0.78 + 0.22 * Math.sin(t * 2.6));
        else if (st.free) fill = rgba(mix(AMBER, AMBER_HOT, 0.25 + 0.2 * Math.sin(t * 1.4 + phase)), 1);
        else if (st.closed) fill = WIN_CLOSED;
        else fill = WIN_BUSY;
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fill();
        if (st.free || st.mine) {
          const cx = (pts[0][0] + pts[2][0]) / 2, cy = (pts[0][1] + pts[2][1]) / 2;
          const sc = project(cam, win.center[0], win.center[1], win.center[2], tmp[0]).s;
          const col = st.mine ? MOON : AMBER;
          const pulse = st.mine ? 0.75 + 0.25 * Math.sin(t * 2.6) : 0.85 + 0.15 * Math.sin(t * 1.4 + phase);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (const [rad, a] of [[10, 0.5], [26, 0.2], [64, 0.07]]) {
            const R = rad * sc;
            const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
            g.addColorStop(0, rgba(col, a * pulse));
            g.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
        if (st.mine) overlay.mine.push({ room, win, b });
      }
    }

    // roof with a parapet line
    const r = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]].map(([x, z]) => project(cam, x, h, z, P()));
    if (r.every((p) => p.ok) && faceVisible(cam, [0, 1, 0], [0, h, 0])) {
      const fog = fogOf(r[0].depth, cam);
      ctx.fillStyle = rgba(mix(mix(ROOF, WALL_LIT, isMain ? lambert([0, 1, 0]) * 0.35 : 0), BG, fog * 0.6));
      ctx.beginPath(); poly(ctx, r); ctx.fill();
      const ins = 3.2;
      const ri = [[b.x0 + ins, b.z0 + ins], [b.x1 - ins, b.z0 + ins], [b.x1 - ins, b.z1 - ins], [b.x0 + ins, b.z1 - ins]].map(([x, z]) => project(cam, x, h, z, P()));
      ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); poly(ctx, ri); ctx.stroke();
      ctx.strokeStyle = isMain ? "rgba(238,240,243,0.12)" : "rgba(238,240,243,0.05)";
      ctx.beginPath(); poly(ctx, r); ctx.stroke();
    }
    if (isMain && b.label && k > 0.98) {
      const lp = project(cam, (b.x0 + b.x1) / 2, h + 16, (b.z0 + b.z1) / 2, P());
      if (lp.ok) overlay.labels.push({ text: b.label.toUpperCase(), x: lp.x, y: lp.y, roofY: project(cam, (b.x0 + b.x1) / 2, h, (b.z0 + b.z1) / 2, P()).y });
    }
  }

  // ── overlays: labels, the pulse round your room, the beacon, the ghost ──
  const mono = `500 ${view.narrow ? 9 : 10}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.font = mono;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (view.labels !== false) {
    for (const l of overlay.labels) {
      ctx.strokeStyle = "rgba(238,240,243,0.18)";
      ctx.beginPath(); ctx.moveTo(l.x, l.roofY - 2); ctx.lineTo(l.x, l.y + 4); ctx.stroke();
      ctx.fillStyle = "rgba(238,240,243,0.46)";
      ctx.fillText(spaced(l.text), l.x, l.y);
    }
  }

  for (const m of overlay.mine) {
    if (m.hidden) continue;
    const p = project(cam, m.win.center[0], m.win.center[1], m.win.center[2], tmp[0]);
    for (let i = 0; i < 2; i++) {
      const ph = ((t * 0.55 + i * 0.5) % 1);
      ctx.strokeStyle = `rgba(238,240,243,${0.5 * (1 - ph)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, (8 + ph * 34) * p.s, (5 + ph * 20) * p.s, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Labels never overlap each other and stay inside the canvas.
  const placed = [];
  const tagBox = (x, y, line1, line2) => {
    ctx.font = mono;
    const w = Math.max(measure(ctx, spaced(line1)), line2 ? measure(ctx, spaced(line2)) : 0) + 18;
    const hgt = line2 ? 34 : 21;
    let bx = Math.round(Math.min(W - w - 6, Math.max(6, x - w / 2)));
    let by = Math.round(y - hgt);
    for (let guard = 0; guard < 6; guard++) {
      const hit = placed.find((r) => bx < r.x + r.w + 4 && bx + w + 4 > r.x && by < r.y + r.h + 4 && by + hgt + 4 > r.y);
      if (!hit) break;
      by = hit.y - hgt - 6;
    }
    by = Math.max(view.topInset || 6, by);
    const box = { x: bx, y: by, w, h: hgt };
    placed.push(box);
    return box;
  };
  const tag = (box, line1, line2, tone) => {
    const { x: bx, y: by, w, h: hgt } = box;
    ctx.fillStyle = "rgba(7,9,13,0.78)";
    ctx.beginPath(); roundRectPath(ctx, bx, by, w, hgt, 6); ctx.fill();
    ctx.strokeStyle = tone === "amber" ? "rgba(255,181,71,0.55)" : "rgba(238,240,243,0.4)";
    ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = tone === "amber" ? "#FFB547" : "#EEF0F3";
    ctx.textAlign = "center";
    ctx.fillText(spaced(line1), bx + w / 2, by + 14);
    if (line2) { ctx.fillStyle = "rgba(238,240,243,0.62)"; ctx.fillText(spaced(line2), bx + w / 2, by + 27); }
  };

  const beaconTop = campus.maxH + (view.narrow ? 44 : 64);
  const drawBeacon = (o, tone, l1, l2) => {
    const c = o.win.center;
    const p0 = project(cam, c[0], c[1] + 5, c[2] + 1, P()), p1 = project(cam, c[0], beaconTop, c[2] + 1, P());
    if (!p0.ok || !p1.ok) return;
    const box = tagBox(p1.x, p1.y - 8, l1, l2);
    const topY = box.y + box.h;
    const tx = Math.min(box.x + box.w - 8, Math.max(box.x + 8, p0.x));
    const g = ctx.createLinearGradient(p0.x, p0.y, tx, topY);
    const col = tone === "amber" ? AMBER : MOON;
    g.addColorStop(0, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0.2));
    ctx.strokeStyle = g; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(tx, topY + 8); ctx.lineTo(tx, topY); ctx.stroke();
    ctx.fillStyle = rgba(col, 1);
    ctx.beginPath(); ctx.arc(tx, topY + 8, 2.2, 0, Math.PI * 2); ctx.fill();
    tag(box, l1, l2, tone);
  };
  // A beacon shows even when its window has turned away from the camera.
  for (const [id, st] of live.state) {
    const wins = live.wins.get(id);
    if (!wins || !wins.length) continue;
    const mid = wins[Math.floor(wins.length / 2)];
    const o = { room: id, win: mid.building.windows[mid.index], b: mid.building };
    if (st.best && !overlay.best) overlay.best = o;
    if (st.mine && !overlay.mine.some((m) => m.room === id)) overlay.mine.push({ ...o, hidden: true });
  }
  const mineNotBest = overlay.mine.find((m) => !(overlay.best && overlay.best.room === m.room));
  if (overlay.best) {
    const st = live.state.get(overlay.best.room) || {};
    drawBeacon(overlay.best, st.mine ? "moon" : "amber", st.label || "Best pick", st.note || null);
  }
  if (mineNotBest) {
    const st = live.state.get(mineNotBest.room) || {};
    drawBeacon(mineNotBest, "moon", "Your room", st.label || null);
  }

  if (live.ghost) {
    const g = live.ghost;
    const gp = project(cam, g.x, g.y, g.z, tmp[3]);
    if (gp.ok) drawGhost(ctx, gp.x, gp.y, Math.max(view.narrow ? 7 : 9, 15 * gp.s), t, Math.max(-0.35, Math.min(0.35, (g.vx || 0) * 0.004)), g.alpha ?? 1);
  }
}

// Letter-spaced uppercase for canvas labels (canvas has no letter-spacing everywhere).
function spaced(s) { return String(s).toUpperCase().split("").join("\u200A"); }
function measure(ctx, s) { return ctx.measureText ? ctx.measureText(s).width : s.length * 6.2; }
