// Validates every Soccer Pitch King level against the schema documented
// in src/levels.js, and instantiates each level in the real physics
// engine (src/physics.js) headlessly to prove the world simulates
// without blowing up.
//
// Levels do NOT encode an intended solution, so this deliberately does
// not attempt to prove solvability — it checks structural invariants
// plus physics instantiation (finite, valid outcomes for canned kicks).
//
// Hard errors fail the run; warnings are printed but never fail CI.
// Run: node tools/validate-levels.mjs

import { LEVELS, assistFor } from "../src/levels.js";
import {
  makeBall, launch, simulate, BALL_R, GOAL_W, GOAL_H, STEP_DT,
} from "../src/physics.js";

let failures = 0;
let warnings = 0;
const fail = (id, msg) => { failures++; console.error(`  ✗ ${id}: ${msg}`); };
const warn = (id, msg) => { warnings++; console.warn(`  ⚠ ${id}: ${msg}`); };

// Geometry constants (mirrors src/levels.js comments and src/game.js
// world construction — keep in sync if those change).
const PITCH_X = 15;          // x = -15..15
const OUT_Z = 36;            // physics "out of play" far bound
const DEFENDER_R = 0.55;     // game.js: r 0.55, h 1.9
const TEAMMATE_R = 1.15;
const KEEPER = { w: 1.4, h: 2.0, d: 0.7 };

const LEVEL_KEYS = new Set([
  "id", "ball", "keeper", "defenders", "teammates", "walls",
  "assist", "star3", "hint",
]);
const STAR3 = new Set(["any", "curve", "corner", "pass", "wall", "clean"]);
const HINTS = new Set(["swipe", "curve", "pass"]);
const OUTCOMES = new Set(["goal", "save", "out", "rest", "none"]);

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isVec2 = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);

function inPitch(id, what, x, z) {
  if (Math.abs(x) > PITCH_X) fail(id, `${what} x=${x} outside pitch (|x| <= ${PITCH_X})`);
  if (z < -2 || z > OUT_Z) fail(id, `${what} z=${z} outside pitch (-2..${OUT_Z})`);
}

function buildWorld(lvl) {
  // Mirrors game.js world construction.
  return {
    defenders: lvl.defenders.map((d) => ({ x: d.x, z: d.z, r: DEFENDER_R, h: 1.9 })),
    walls: lvl.walls.map((w) => ({ ...w })),
    teammates: lvl.teammates.map((t) => ({ x: t.x, z: t.z, r: TEAMMATE_R, used: false })),
    keeper: lvl.keeper
      ? { x: lvl.keeper.x, z: lvl.keeper.z, ...KEEPER, active: true }
      : null,
  };
}

if (!Array.isArray(LEVELS) || LEVELS.length === 0) {
  console.error("LEVELS is empty or not an array");
  process.exit(1);
}

const seenIds = new Set();

for (let i = 0; i < LEVELS.length; i++) {
  const lvl = LEVELS[i];
  const problems = failures;
  const id = isNum(lvl.id) ? lvl.id : `#${i}`;

  // ---- identity ----
  if (!isNum(lvl.id)) fail(id, "id must be a finite number");
  else {
    if (seenIds.has(lvl.id)) fail(id, "duplicate id");
    seenIds.add(lvl.id);
    if (lvl.id !== i + 1) fail(id, `ids must be sequential: expected ${i + 1} at index ${i}`);
  }

  // ---- unknown keys (typo guard) ----
  for (const key of Object.keys(lvl)) {
    if (!LEVEL_KEYS.has(key)) fail(id, `unknown key "${key}"`);
  }

  // ---- ball ----
  if (!isVec2(lvl.ball)) fail(id, "ball must be [x, z] finite numbers");
  else {
    const [bx, bz] = lvl.ball;
    inPitch(id, "ball", bx, bz);
    if (bz <= 0) fail(id, `ball z=${bz} must be in front of the goal line`);
    if (bz < 10 || bz > 24) warn(id, `ball z=${bz} outside documented start range 10..24`);
  }

  // ---- keeper ----
  if (lvl.keeper !== null && lvl.keeper !== undefined) {
    const k = lvl.keeper;
    if (typeof k !== "object") fail(id, "keeper must be null or an object");
    else {
      for (const f of ["x", "z", "speed", "reaction"]) {
        if (!isNum(k[f])) fail(id, `keeper.${f} must be a finite number`);
      }
      if (isNum(k.speed) && k.speed < 0) fail(id, "keeper.speed must be >= 0");
      if (isNum(k.reaction) && k.reaction < 0) fail(id, "keeper.reaction must be >= 0");
      if (isNum(k.x) && Math.abs(k.x) > GOAL_W / 2)
        warn(id, `keeper x=${k.x} starts outside the goal mouth (|x| <= ${GOAL_W / 2})`);
      if (isNum(k.z) && (k.z <= 0 || k.z > 2))
        warn(id, `keeper z=${k.z} unusual (expected ~0.8, in (0, 2])`);
    }
  } else if (lvl.keeper === undefined) {
    fail(id, "keeper must be present (use null for an empty goal)");
  }

  // ---- defenders ----
  if (!Array.isArray(lvl.defenders)) fail(id, "defenders must be an array");
  else for (const [j, d] of lvl.defenders.entries()) {
    if (!isNum(d.x) || !isNum(d.z)) { fail(id, `defenders[${j}] x/z must be finite`); continue; }
    inPitch(id, `defenders[${j}]`, d.x, d.z);
    if (isVec2(lvl.ball) && d.z >= lvl.ball[1])
      warn(id, `defenders[${j}] z=${d.z} is behind the ball (ball z=${lvl.ball[1]})`);
    const p = d.patrol;
    if (p !== undefined) {
      if (p.axis !== "x" && p.axis !== "z") fail(id, `defenders[${j}].patrol.axis must be 'x' or 'z'`);
      for (const f of ["range", "speed", "phase"]) {
        if (!isNum(p[f])) fail(id, `defenders[${j}].patrol.${f} must be a finite number`);
      }
      if (isNum(p.range) && p.range <= 0) fail(id, `defenders[${j}].patrol.range must be > 0`);
      if (p.axis === "x" && isNum(p.range) && Math.abs(d.x) + p.range > PITCH_X)
        warn(id, `defenders[${j}] patrol swings off the pitch`);
    }
  }

  // ---- teammates ----
  if (!Array.isArray(lvl.teammates)) fail(id, "teammates must be an array");
  else for (const [j, t] of lvl.teammates.entries()) {
    if (!isNum(t.x) || !isNum(t.z)) { fail(id, `teammates[${j}] x/z must be finite`); continue; }
    inPitch(id, `teammates[${j}]`, t.x, t.z);
    if (t.z <= 0) fail(id, `teammates[${j}] must be in front of the goal line`);
  }

  // ---- walls ----
  if (!Array.isArray(lvl.walls)) fail(id, "walls must be an array");
  else for (const [j, w] of lvl.walls.entries()) {
    for (const f of ["x", "z", "w"]) {
      if (!isNum(w[f])) fail(id, `walls[${j}].${f} must be a finite number`);
    }
    if (isNum(w.w) && w.w <= 0) fail(id, `walls[${j}].w must be > 0`);
    for (const f of ["h", "d", "ry"]) {
      if (w[f] !== undefined && !isNum(w[f])) fail(id, `walls[${j}].${f} must be a finite number`);
    }
    if (isNum(w.x) && isNum(w.z)) inPitch(id, `walls[${j}]`, w.x, w.z);
  }

  // ---- nothing may overlap the ball's starting spot ----
  if (isVec2(lvl.ball)) {
    const [bx, bz] = lvl.ball;
    const near = (x, z, r, what) => {
      if (Math.hypot(x - bx, z - bz) < r + BALL_R) fail(id, `${what} overlaps the ball start`);
    };
    if (Array.isArray(lvl.defenders))
      lvl.defenders.forEach((d, j) => isNum(d.x) && isNum(d.z) && near(d.x, d.z, DEFENDER_R, `defenders[${j}]`));
    if (Array.isArray(lvl.teammates))
      lvl.teammates.forEach((t, j) => isNum(t.x) && isNum(t.z) && near(t.x, t.z, TEAMMATE_R, `teammates[${j}]`));
  }

  // ---- star3 / hint / assist ----
  if (!STAR3.has(lvl.star3)) fail(id, `star3 "${lvl.star3}" not one of ${[...STAR3].join("|")}`);
  if (lvl.hint !== undefined && !HINTS.has(lvl.hint))
    fail(id, `hint "${lvl.hint}" not one of ${[...HINTS].join("|")}`);
  if (lvl.star3 === "pass" && Array.isArray(lvl.teammates) && lvl.teammates.length === 0)
    fail(id, "star3 'pass' requires at least one teammate");
  if (lvl.star3 === "wall" && Array.isArray(lvl.walls) && lvl.walls.length === 0)
    fail(id, "star3 'wall' requires at least one wall");
  if (lvl.hint === "pass" && Array.isArray(lvl.teammates) && lvl.teammates.length === 0)
    fail(id, "hint 'pass' requires at least one teammate");

  const assist = assistFor(lvl);
  if (!isNum(assist.cone) || assist.cone <= 0) fail(id, "assistFor().cone must be > 0");
  if (!isNum(assist.blend) || assist.blend < 0 || assist.blend > 1)
    fail(id, "assistFor().blend must be in 0..1");
  if (typeof assist.power !== "boolean") fail(id, "assistFor().power must be boolean");

  // ---- physics instantiation: canned kicks must simulate sanely ----
  if (problems === failures && isVec2(lvl.ball)) {
    const kicks = [
      { name: "straight", spin: 0, loft: 0.12, speed: 22 },
      { name: "curled", spin: 1.0, loft: 0.18, speed: 20 },
      { name: "lofted", spin: -0.6, loft: 0.5, speed: 18 },
    ];
    for (const kick of kicks) {
      const world = buildWorld(lvl);
      const ball = makeBall(lvl.ball[0], lvl.ball[1]);
      // aim at the goal mouth center
      launch(ball, -ball.x, -ball.z, kick.speed, kick.loft, kick.spin);
      const r = simulate(ball, world, { maxTime: 4.0, keeperMode: "static" });
      if (!OUTCOMES.has(r.outcome))
        fail(id, `${kick.name} kick produced unknown outcome "${r.outcome}"`);
      for (const f of ["x", "y", "z", "vx", "vy", "vz"]) {
        if (!Number.isFinite(r.endBall[f])) {
          fail(id, `${kick.name} kick produced non-finite ball.${f}`);
          break;
        }
      }
    }
  }

  if (problems === failures) console.log(`  ✓ ${lvl.id} (${lvl.star3})`);
}

// Sanity on shared physics constants the levels implicitly rely on.
if (!(STEP_DT > 0 && STEP_DT < 0.02)) { failures++; console.error(`  ✗ STEP_DT=${STEP_DT} not a sane fixed timestep`); }
if (!(GOAL_W > 0 && GOAL_H > 0)) { failures++; console.error("  ✗ goal dimensions must be positive"); }

if (warnings) console.warn(`\n${warnings} warning(s) (non-fatal)`);
console.log(
  failures === 0
    ? `\nAll ${LEVELS.length} levels valid ✅`
    : `\n${failures} problem(s) found ❌`
);
process.exit(failures ? 1 : 0);
