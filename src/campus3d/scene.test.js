// Plain Node test for the campus scene math (no browser needed).
// Run: node --test src/campus3d/scene.test.js   (also part of `npm test`)
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCampus, assignRooms, DEFAULT_YAW, DEFAULT_PITCH, makeCamera, project, faceVisible, paintOrder, frameFor, parseFloor, MAIN_BLOCKS,
} from "./scene.js";
import { ROOM_POSITIONS } from "../campus.js";

// The app's six rooms (block + floor as App.jsx has them).
const ROOMS = [
  { id: "A2-104", block: "A2 Block", floor: "1st floor", capacity: 60 },
  { id: "D-Block-LT3", block: "D Block", floor: "Ground floor", capacity: 120 },
  { id: "CSE-Lab-9", block: "CSE Block", floor: "2nd floor", capacity: 40 },
  { id: "A1-212", block: "A1 Block", floor: "2nd floor", capacity: 70 },
  { id: "Library-Pod-4", block: "Central Library", floor: "3rd floor", capacity: 8 },
  { id: "D-Block-210", block: "D Block", floor: "2nd floor", capacity: 55 },
].map((r) => ({ ...r, pos: ROOM_POSITIONS[r.id] }));

const campus = buildCampus();

test("all five main blocks are built, with windows", () => {
  for (const b of MAIN_BLOCKS) {
    const built = campus.buildings.find((x) => x.id === b.id);
    assert.ok(built, `missing ${b.id}`);
    assert.equal(built.floors, b.floors);
    assert.ok(built.windows.length > 20, `${b.id} has too few windows`);
    assert.ok(built.x1 > built.x0 && built.z1 > built.z0);
  }
});

test("floors parse the way App.jsx writes them", () => {
  assert.equal(parseFloor("Ground floor"), 0);
  assert.equal(parseFloor("1st floor"), 1);
  assert.equal(parseFloor("3rd floor"), 3);
  assert.equal(parseFloor(2), 2);
  assert.equal(parseFloor(undefined), 0);
});

test("every room gets its own windows, on its own block and floor", () => {
  const map = assignRooms(campus, ROOMS);
  const seen = new Set();
  for (const r of ROOMS) {
    const wins = map.get(r.id);
    assert.ok(wins && wins.length >= 1, `${r.id} has no window`);
    for (const { building, index } of wins) {
      assert.equal(building.id, r.block);
      const w = building.windows[index];
      assert.equal(w.floor, parseFloor(r.floor));
      assert.equal(w.side, building.roomSide);
      const k = `${building.id}:${index}`;
      assert.ok(!seen.has(k), `window shared: ${k}`);
      seen.add(k);
    }
  }
  assert.equal(map.get("D-Block-LT3").length, 3, "lecture theatre lights three windows");
  assert.equal(map.get("Library-Pod-4").length, 1, "pod lights one window");
});

test("the target projects to the frame anchor", () => {
  const cam = makeCamera({ yaw: 0.3, pitch: 0.5, dist: 1200, f: 800, cx: 400, cy: 300, target: [0, 40, 0] });
  const p = project(cam, 0, 40, 0);
  assert.ok(p.ok);
  assert.ok(Math.abs(p.x - 400) < 1e-9 && Math.abs(p.y - 300) < 1e-9);
  const up = project(cam, 0, 140, 0);
  assert.ok(up.y < p.y, "higher points draw higher on screen");
});

test("from the south the south faces show and the north faces hide", () => {
  const cam = makeCamera({ yaw: 0, pitch: 0.5, dist: 1200, f: 800 });
  const b = campus.buildings.find((x) => x.id === "CSE Block");
  const mid = (w) => [(w.a[0] + w.b[0]) / 2, b.h / 2, (w.a[1] + w.b[1]) / 2];
  const S = b.walls.find((w) => w.side === "S"), N = b.walls.find((w) => w.side === "N");
  assert.equal(faceVisible(cam, S.n, mid(S)), true);
  assert.equal(faceVisible(cam, N.n, mid(N)), false);
  assert.equal(faceVisible(cam, [0, 1, 0], [0, b.h, 0]), true, "roof is seen from above");
});

test("painter's order draws far blocks before near ones", () => {
  const cam = makeCamera({ yaw: 0, pitch: 0.5, dist: 1200, f: 800 });
  const order = paintOrder(cam, campus.buildings).map((b) => b.id);
  // From the south, CSE (north) is behind the Library, A2 behind A1.
  assert.ok(order.indexOf("CSE Block") < order.indexOf("Central Library"));
  assert.ok(order.indexOf("A2 Block") < order.indexOf("A1 Block"));
});

test("the campus stays on screen at laptop and phone sizes", () => {
  for (const [w, h, narrow] of [[1440, 860, false], [1280, 720, false], [390, 360, true], [360, 300, true]]) {
    const fr = frameFor(w, h, campus, { narrow });
    for (const yaw of [DEFAULT_YAW - 0.45, DEFAULT_YAW, DEFAULT_YAW + 0.45]) {
      const cam = makeCamera({ yaw, pitch: DEFAULT_PITCH, dist: fr.dist, f: fr.f, cx: fr.cx, cy: fr.cy, target: [0, 40, 0] });
      for (const b of campus.buildings.filter((x) => x.kind === "main")) {
        for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) {
          for (const y of [0, b.h]) {
            const p = project(cam, x, y, z);
            assert.ok(p.ok, "in front of the camera");
            assert.ok(p.x > -w * 0.02 && p.x < w * 1.02, `x off screen at ${w}x${h} yaw ${yaw}: ${p.x}`);
            assert.ok(p.y > 0 && p.y < h, `y off screen at ${w}x${h} yaw ${yaw}: ${p.y}`);
          }
        }
      }
    }
  }
});

test("each room's windows face the default camera", () => {
  const cam = makeCamera({ yaw: DEFAULT_YAW, pitch: DEFAULT_PITCH, dist: 1250, f: 900 });
  const map = assignRooms(campus, ROOMS);
  for (const r of ROOMS) {
    for (const { building, index } of map.get(r.id)) {
      const w = building.windows[index];
      const wall = building.walls[w.wall];
      assert.ok(faceVisible(cam, wall.n, w.center), `${r.id} window faces away`);
    }
  }
});
