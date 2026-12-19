// ─────────────────────────────────────────────────────────────────────────────
// GhostSlot campus scene: pure geometry + projection math (no DOM, no canvas).
//
// The campus is drawn from the same layout as the 2D map (src/campus.js):
// MAP_ZONES gives each block's footprint, ROOM_POSITIONS says where a room
// sits. Map units are used as world units: world x = map x, world z = map y,
// both shifted so the five main blocks are centred on the origin; y is up.
//
// Kept free of browser APIs so it can be tested in plain Node
// (src/campus3d/scene.test.js).
// ─────────────────────────────────────────────────────────────────────────────
import { MAP_ZONES, ROOM_POSITIONS } from "../campus.js";

export const FLOOR_H = 21;
export const DEFAULT_YAW = 0.34;     // camera from the south-east
export const DEFAULT_PITCH = 0.44;          // world units per storey
const INSET = 7;                    // breathing room between blocks
const WIN_SPACING = 15;             // window pitch along a wall
const WIN_W = 7.2;
const WIN_H = 10.5;
const WIN_MARGIN = 9;

// The five blocks the app's rooms live in, and how tall each one is.
// `match` is how the block is found in MAP_ZONES (labels there are longer).
// `roomSide` is the wall its rooms' windows go on: the side the default
// camera (south-east, from the main gate) can see. CSE sits right behind the
// Library (and A2 right behind A1), so their rooms show on the east face.
export const MAIN_BLOCKS = [
  { id: "A2 Block", label: "A2", match: "A2 Block", floors: 4, roomSide: "E" },
  { id: "A1 Block", label: "A1", match: "A1 Block", floors: 4, roomSide: "S" },
  { id: "CSE Block", label: "CSE Block", match: "CSE Block", floors: 5, roomSide: "E" },
  { id: "Central Library", label: "Library", match: "Central Library", floors: 4, roomSide: "S" },
  { id: "D Block", label: "D Block", match: "D Block", floors: 6, roomSide: "S" },
];
// Low, windowless context massing so the five blocks don't float alone.
const CONTEXT_BLOCKS = [
  { match: "Kalpana Chawla Block", floors: 1.3 },
  { match: "Food Republic", floors: 1 },
  { match: "DSW", floors: 1.5 },
];

// Small deterministic PRNG so ambient window lighting is the same every load.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function parseFloor(floor) {
  if (typeof floor === "number" && Number.isFinite(floor)) return Math.max(0, Math.floor(floor));
  const s = String(floor || "").toLowerCase();
  if (/ground/.test(s)) return 0;
  const m = s.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

function zoneFor(match) {
  return MAP_ZONES.find((z) => z.label === match) || MAP_ZONES.find((z) => z.label.startsWith(match)) || null;
}

// Wall faces of a box, each with its outward normal. Corners run along the
// ground edge (a → b); the wall rises from there.
function wallsOf(x0, z0, x1, z1) {
  return [
    { side: "S", a: [x0, z1], b: [x1, z1], n: [0, 0, 1] },
    { side: "E", a: [x1, z1], b: [x1, z0], n: [1, 0, 0] },
    { side: "N", a: [x1, z0], b: [x0, z0], n: [0, 0, -1] },
    { side: "W", a: [x0, z0], b: [x0, z1], n: [-1, 0, 0] },
  ];
}

// Build the whole campus once. Returns world-space geometry.
export function buildCampus() {
  const main = MAIN_BLOCKS.map((b) => ({ ...b, zone: zoneFor(b.match) })).filter((b) => b.zone);
  // Centre on the five main blocks.
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const { zone: z } of main) {
    minX = Math.min(minX, z.x); maxX = Math.max(maxX, z.x + z.w);
    minZ = Math.min(minZ, z.y); maxZ = Math.max(maxZ, z.y + z.h);
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const toWorld = (mx, mz) => [mx - cx, mz - cz];

  const random = rng(20261219);
  const buildings = [];
  const make = (zone, floors, extra) => {
    const [x0, z0] = toWorld(zone.x + INSET, zone.y + INSET);
    const [x1, z1] = toWorld(zone.x + zone.w - INSET, zone.y + zone.h - INSET);
    const h = floors * FLOOR_H;
    const walls = wallsOf(x0, z0, x1, z1);
    const b = { x0, z0, x1, z1, h, floors, walls, windows: [], ...extra };
    if (extra.kind === "main") {
      walls.forEach((w, wi) => {
        const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const cols = Math.max(1, Math.floor((len - 2 * WIN_MARGIN) / WIN_SPACING));
        const lead = (len - cols * WIN_SPACING) / 2;
        const ux = (w.b[0] - w.a[0]) / len, uz = (w.b[1] - w.a[1]) / len;
        const off = 0.6; // windows sit just proud of the wall so they never z-fight
        for (let f = 0; f < floors; f++) {
          const yb = f * FLOOR_H + (FLOOR_H - WIN_H) / 2 + 0.6;
          for (let c = 0; c < cols; c++) {
            const s0 = lead + c * WIN_SPACING + (WIN_SPACING - WIN_W) / 2, s1 = s0 + WIN_W;
            const p = (s, y) => [w.a[0] + ux * s + w.n[0] * off, y, w.a[1] + uz * s + w.n[2] * off];
            const corners = [p(s0, yb), p(s1, yb), p(s1, yb + WIN_H), p(s0, yb + WIN_H)];
            const r = random();
            b.windows.push({
              wall: wi, side: w.side, floor: f, col: cols ? c : 0, cols,
              corners,
              center: [(corners[0][0] + corners[2][0]) / 2, yb + WIN_H / 2, (corners[0][2] + corners[2][2]) / 2],
              // ambient: 0 dark glass, 1 dim slate lamp, 2 brighter slate
              ambient: r < 0.12 ? 2 : r < 0.34 ? 1 : 0,
              roomId: null,
            });
          }
        }
      });
    }
    buildings.push(b);
    return b;
  };

  main.forEach((b) => make(b.zone, b.floors, { id: b.id, label: b.label, kind: "main", roomSide: b.roomSide || "S" }));
  CONTEXT_BLOCKS.forEach((c) => { const z = zoneFor(c.match); if (z) make(z, c.floors, { id: c.match, label: null, kind: "context" }); });

  // Flat things drawn on the ground: sports areas and roads (from the map).
  const flats = MAP_ZONES.filter((z) => z.kind === "sport" || z.kind === "ground").map((z) => {
    const [x0, z0] = toWorld(z.x, z.y); const [x1, z1] = toWorld(z.x + z.w, z.y + z.h);
    return { x0, z0, x1, z1, kind: z.kind };
  });
  const roads = [
    [486, 80, 512, 596], [90, 266, 990, 282], [90, 472, 620, 488], [0, 600, 1000, 636],
  ].map(([ax, az, bx, bz]) => { const [x0, z0] = toWorld(ax, az); const [x1, z1] = toWorld(bx, bz); return { x0, z0, x1, z1 }; });

  let radius = 0;
  for (const b of buildings) if (b.kind === "main") for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z1], [b.x0, b.z1], [b.x1, b.z0]]) radius = Math.max(radius, Math.hypot(x, z));
  const maxH = Math.max(...buildings.map((b) => b.h));
  return { buildings, flats, roads, center: { x: cx, z: cz }, radius, maxH, toWorld };
}

// Which windows belong to which room. A room lights windows on its block's
// room side (the side the camera looks at), on its own floor, at the column
// nearest its map position. Bigger rooms light more windows.
export function assignRooms(campus, rooms) {
  const out = new Map();
  const taken = new Set();
  for (const room of rooms) {
    const b = campus.buildings.find((x) => x.kind === "main" && x.id === room.block);
    if (!b) continue;
    const floor = Math.min(b.floors - 1, parseFloor(room.floor));
    const side = b.roomSide;
    const row = b.windows.filter((w) => w.side === side && w.floor === floor);
    if (!row.length) continue;
    const cols = row[0].cols;
    const pos = room.pos || ROOM_POSITIONS[room.id];
    let frac = 0.5;
    if (pos) {
      const [wx, wz] = campus.toWorld(pos.x, pos.y);
      // Columns run along the wall from its first corner (see wallsOf).
      if (side === "S") frac = (wx - b.x0) / Math.max(1, b.x1 - b.x0);
      else if (side === "N") frac = (b.x1 - wx) / Math.max(1, b.x1 - b.x0);
      else if (side === "E") frac = (b.z1 - wz) / Math.max(1, b.z1 - b.z0);
      else frac = (wz - b.z0) / Math.max(1, b.z1 - b.z0);
    }
    const span = room.capacity > 90 ? 3 : room.capacity > 24 ? 2 : 1;
    let start = Math.round(Math.min(0.999, Math.max(0, frac)) * cols - span / 2);
    start = Math.max(0, Math.min(cols - span, start));
    // Slide along the floor until the run of windows is free.
    const key = (c) => `${b.id}|${floor}|${c}`;
    const freeRun = (s) => { for (let c = s; c < s + span; c++) if (taken.has(key(c))) return false; return true; };
    let s = start;
    for (let k = 0; k < cols && !freeRun(s); k++) s = (start + k + 1) % Math.max(1, cols - span + 1);
    if (!freeRun(s)) continue;
    const ids = [];
    for (let c = s; c < s + span; c++) {
      taken.add(key(c));
      const wi = b.windows.findIndex((w) => w.side === side && w.floor === floor && w.col === c);
      if (wi >= 0) ids.push({ building: b, index: wi });
    }
    out.set(room.id, ids);
  }
  return out;
}

// ── camera ──────────────────────────────────────────────────────────────────
// Orbit camera around `target`. yaw 0 looks north from the south (from the
// main gate); pitch is the angle above the ground; f is the focal length in
// pixels; (cx, cy) is where the target lands on screen.
export function makeCamera({ yaw = 0, pitch = 0.5, dist = 1200, f = 900, cx = 0, cy = 0, target = [0, 40, 0] }) {
  const cy_ = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {
    yaw, pitch, dist, f, cx, cy, target, cy_, sy, cp, sp,
    pos: [target[0] + dist * sy * cp, target[1] + dist * sp, target[2] + dist * cy_ * cp],
  };
}

// World point → screen. depth is the distance along the view direction.
export function project(cam, x, y, z, out) {
  const px = x - cam.target[0], py = y - cam.target[1], pz = z - cam.target[2];
  const x1 = px * cam.cy_ - pz * cam.sy;
  const z1 = px * cam.sy + pz * cam.cy_;
  const y2 = py * cam.cp - z1 * cam.sp;
  const z2 = py * cam.sp + z1 * cam.cp;
  const depth = cam.dist - z2;
  const o = out || {};
  o.depth = depth;
  if (depth < 1) { o.ok = false; o.x = 0; o.y = 0; o.s = 0; return o; }
  const k = cam.f / depth;
  o.ok = true; o.s = k; o.x = cam.cx + x1 * k; o.y = cam.cy - y2 * k;
  return o;
}

// A face is visible when its outward normal points toward the camera.
export function faceVisible(cam, normal, point) {
  return normal[0] * (cam.pos[0] - point[0]) + normal[1] * (cam.pos[1] - point[1]) + normal[2] * (cam.pos[2] - point[2]) > 0;
}

// Painter's order: farthest building first.
export function paintOrder(cam, buildings) {
  return buildings
    .map((b) => {
      const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
      // Distance to the nearest point of the footprint, so a long block that
      // reaches toward the camera is drawn after a squat one behind it.
      const nx = Math.max(b.x0, Math.min(cam.pos[0], b.x1)), nz = Math.max(b.z0, Math.min(cam.pos[2], b.z1));
      const d = Math.hypot(cam.pos[0] - nx, cam.pos[2] - nz) * 0.7 + Math.hypot(cam.pos[0] - mx, cam.pos[2] - mz) * 0.3;
      return { b, d };
    })
    .sort((a, b) => b.d - a.d)
    .map((x) => x.b);
}

// Where the campus sits on the canvas, and how big. On wide screens the
// right-hand dock covers part of the canvas, so the campus moves left.
export function frameFor(width, height, campus, { narrow = width < 760, reserveRight = true } = {}) {
  let ax, ay, availW, availH;
  if (narrow) {
    ax = 0.5; ay = 0.47; availW = width * 0.9; availH = height * 0.74;
  } else {
    const pad = Math.max(14, Math.min(36, width * 0.024));
    const gut = Math.max(16, Math.min(40, width * 0.024));
    const dock = reserveRight ? Math.min(520, Math.max(400, width * 0.34)) : 0;
    const usable = width - dock - (reserveRight ? gut : 0) - pad * 2;
    ax = (pad + usable / 2) / width; ay = 0.36; availW = usable * 0.97; availH = height * 0.5;
  }
  const dist = 1250;
  const R = campus.radius;
  // Projected width of the campus is about 2R·f/dist; its height about
  // (2R·sin(pitch) + maxH)·f/dist at the default pitch.
  const fw = (availW * dist) / (2 * R);
  const fh = (availH * dist) / (2 * R * Math.sin(DEFAULT_PITCH) + campus.maxH * 1.3);
  return { f: Math.max(120, Math.min(fw, fh)), cx: ax * width, cy: ay * height, dist };
}

// ── colour helpers ──────────────────────────────────────────────────────────
export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
export function rgba(c, a = 1) { return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`; }

// Moonlight from high up, front right: south faces catch the most, east less.
const LIGHT = (() => { const v = [0.31, 0.71, 0.63]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
export function lambert(normal) {
  return Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]);
}

export const easeOutCubic = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
