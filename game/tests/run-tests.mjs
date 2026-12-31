// Headless checks for the opening. Run from the game folder: node tests/run-tests.mjs
// They drive the real player and physics code with scripted input, no browser needed.
import RAPIER from "../vendor/rapier.mjs";
import { GameWorld } from "../src/world.js";
import { Player } from "../src/player.js";
import { opening } from "../src/levels/opening.js";
import { GraftingFork } from "../src/fork.js";

const STEP = 1 / 60;
await RAPIER.init();

function fresh(spawn = opening.spawn) {
  const world = new GameWorld(RAPIER, opening);
  const player = new Player(world, spawn);
  const fork = new GraftingFork(world, player);
  return { world, player, fork };
}

// Turns the player to look straight at a world point.
function lookAt(player, x, y, z) {
  const e = player.eye;
  const dx = x - e.x, dy = y - e.y, dz = z - e.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}
const ent = (g, id) => g.world.entities.get(id);

function run({ world, player }, seconds, input = {}) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    player.update(STEP, typeof input === "function" ? input(i * STEP) : input);
    world.step(STEP);
  }
}

// Points the player at a target on the ground plane, then walks there.
function face(player, x, z) {
  const p = player.position;
  player.yaw = Math.atan2(-(x - p.x), -(z - p.z));
}

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push([true, name]);
  } catch (error) {
    results.push([false, `${name}: ${error.message}`]);
  }
}
function expect(cond, message) {
  if (!cond) throw new Error(message);
}
const fmt = p => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;

check("spawn: Mara lands and stands on the crash deck", () => {
  const g = fresh();
  run(g, 1.5);
  const p = g.player.position;
  expect(g.player.grounded, `not grounded at ${fmt(p)}`);
  expect(Math.abs(p.y - 0.85) < 0.1, `standing height wrong at ${fmt(p)}`);
});

check("walking: forward input moves her across the deck", () => {
  const g = fresh();
  run(g, 0.5);
  const start = g.player.position;
  face(g.player, 4, 3.5);
  run(g, 1.5, { forward: 1 });
  const end = g.player.position;
  const moved = Math.hypot(end.x - start.x, end.z - start.z);
  expect(moved > 4.5 && moved < 7, `moved ${moved.toFixed(2)} m in 1.5 s`);
});

check("rails: the west rail stops her walking off", () => {
  const g = fresh();
  run(g, 0.5);
  face(g.player, -20, 3.5);
  run(g, 3, { forward: 1 });
  const p = g.player.position;
  expect(p.x > -8 && g.player.grounded, `ended at ${fmt(p)}`);
});

check("falling: walking off the broken span respawns her on firm deck", () => {
  const g = fresh();
  run(g, 0.5);
  face(g.player, 3, 1);
  run(g, 2, { forward: 1 });         // record firm footing mid-deck
  face(g.player, 20, -1.5);
  let fell = false;
  run(g, 8, () => {
    if (g.player.events.some(e => e.type === "fell")) fell = true;
    return fell ? {} : { forward: 1 };
  });
  const p = g.player.position;
  expect(fell, `never fell, ended at ${fmt(p)}`);
  expect(p.x < 7.3 && p.x > -7.3 && p.y > 0.5 && g.player.grounded, `respawned at ${fmt(p)}`);
});

check("rootworks: the ramp takes her down to the rootworks deck", () => {
  const g = fresh({ pos: [5.5, 0.05, 4], yaw: Math.PI });
  run(g, 0.5);
  face(g.player, 5.5, 19);
  run(g, 5, () => (g.player.position.z < 17 ? { forward: 1 } : {}));
  const p = g.player.position;
  expect(p.y < -3.8 && p.y > -4.4 && p.z > 15 && g.player.grounded, `ended at ${fmt(p)}`);
});

check("rootworks: the flood blocks the channel until it drains", () => {
  const g = fresh({ pos: [8, -4.95, 18.5], yaw: 0 });
  run(g, 0.5);
  face(g.player, 19, 18.5);
  run(g, 3, { forward: 1 });
  expect(g.player.position.x < 11.2, `got through the flood to ${fmt(g.player.position)}`);
  g.world.removePiece("flood-barrier");
  run(g, 4, () => (g.player.position.x < 18 ? { forward: 1 } : {}));
  const p = g.player.position;
  expect(p.x > 16 && g.player.grounded, `after draining ended at ${fmt(p)}`);
});

check("rootworks: the far climb leads up to the outer terrace", () => {
  const g = fresh({ pos: [19, -4.95, 12], yaw: 0 });
  run(g, 0.5);
  face(g.player, 19, -2);
  run(g, 4, { forward: 1 });
  const p = g.player.position;
  expect(p.y > 1.2 && p.z < 2 && g.player.grounded, `ended at ${fmt(p)}`);
});

check("upper route: the broken span can't be jumped without a graft", () => {
  const g = fresh({ pos: [6, 0.05, -1.5], yaw: -Math.PI / 2 });
  run(g, 0.5);
  face(g.player, 20, -1.5);
  let fell = false;
  run(g, 6, t => {
    if (g.player.events.length) fell = true;
    return fell ? {} : { forward: 1, sprint: true, jump: g.player.position.x > 7.2 };
  });
  expect(fell, `cleared the gap, ended at ${fmt(g.player.position)}`);
});

check("loose crates settle on the deck and can be shoved", () => {
  const g = fresh({ pos: [0.5, 0.05, 2.2], yaw: -Math.PI / 2 });
  run(g, 1);
  const crate = g.world.entities.get("crate-a").body;
  const before = crate.translation();
  expect(Math.abs(before.y - 0.4) < 0.05, `crate resting at ${fmt(before)}`);
  face(g.player, 2.5, 2.0);
  run(g, 2.5, { forward: 1 });
  const after = crate.translation();
  expect(Math.hypot(after.x - before.x, after.z - before.z) > 0.2, `crate didn't move from ${fmt(before)}`);
});

check("graft: two crates fuse into one body and move together", () => {
  const g = fresh({ pos: [2.9, 0.05, 3.6], yaw: 0 });
  run(g, 1);
  const a = ent(g, "crate-a"), b = ent(g, "crate-b");
  lookAt(g.player, a.body.translation().x, 0.5, a.body.translation().z);
  const first = g.fork.tap();
  expect(g.fork.seated?.entity === a, `first tap: ${first}`);
  lookAt(g.player, b.body.translation().x, 0.5, b.body.translation().z);
  const second = g.fork.tap();
  expect(a.body === b.body, `not fused: ${second}`);
  expect(!g.fork.seated, "tine still seated after fusing");
  // The fused pair moves as one when shoved.
  const before = [a, b].map(e => g.world.worldPose(e).t);
  const gap = Math.hypot(before[0].x - before[1].x, before[0].z - before[1].z);
  a.body.applyImpulse({ x: 0, y: 0, z: -120 }, true);
  run(g, 1);
  const after = [a, b].map(e => g.world.worldPose(e).t);
  const gapAfter = Math.hypot(after[0].x - after[1].x, after[0].z - after[1].z);
  expect(after[1].z < before[1].z - 0.3, `second crate didn't come along: ${fmt(before[1])} -> ${fmt(after[1])}`);
  expect(Math.abs(gapAfter - gap) < 0.02, `fused pair came apart: ${gap.toFixed(3)} -> ${gapAfter.toFixed(3)}`);
});

check("graft: once fused, fusing again just says so", () => {
  const g = fresh({ pos: [2.9, 0.05, 3.6], yaw: 0 });
  run(g, 1);
  const a = ent(g, "crate-a"), b = ent(g, "crate-b");
  const at = e => { const t = g.world.worldPose(e).t; lookAt(g.player, t.x, 0.5, t.z); };
  at(a); g.fork.tap(); at(b); g.fork.tap();
  run(g, 0.1);                                  // the world steps between taps in play, too
  at(a); g.fork.tap();
  at(b);
  const msg = g.fork.tap();
  expect(/already/i.test(msg), `got: ${msg}`);
  expect(a.body === b.body, "came apart");
});

check("graft: a loose plank fused to the deck is fixed for good", () => {
  const g = fresh({ pos: [4.5, 0.05, -0.2], yaw: 0 });
  run(g, 1);
  const plank = ent(g, "plank-a");
  const t = plank.body.translation();
  lookAt(g.player, t.x, t.y + 0.06, t.z + 0.4);
  const first = g.fork.tap();
  expect(g.fork.seated?.entity === plank, `first tap: ${first}`);
  lookAt(g.player, 4.5, 0, -0.9);
  const second = g.fork.tap();
  expect(plank.body.isFixed(), `plank not fixed: ${second}`);
  const before = plank.body.translation();
  plank.body.applyImpulse({ x: 40, y: 0, z: 0 }, true);
  run(g, 1);
  const after = plank.body.translation();
  expect(Math.hypot(after.x - before.x, after.z - before.z) < 0.001, `fixed plank moved: ${fmt(before)} -> ${fmt(after)}`);
});

check("graft: two fixed things won't fuse, and every tap answers", () => {
  const g = fresh({ pos: [6, 0.05, -1.5], yaw: 0 });
  run(g, 0.5);
  lookAt(g.player, 6, 0, -0.5);                 // the deck
  const first = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "crash-deck"), `first: ${first}`);
  lookAt(g.player, 7.6, 0.8, -2.4);             // the west anchor
  const second = g.fork.tap();
  expect(/held fast/i.test(second), `got: ${second}`);
  lookAt(g.player, 6, 30, -1.5);                // the sky
  g.fork.lift();
  const third = g.fork.tap();
  expect(third.length > 0 && !g.fork.seated, `sky tap: ${third}`);
});

check("graft: the vine only takes on an anchor, and not its own", () => {
  const g = fresh({ pos: [7.4, 0.05, -1.5], yaw: -Math.PI / 2 });
  run(g, 0.5);
  lookAt(g.player, 8.15, 0.1, -1.5);
  const first = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "vine-span"), `first: ${first}`);
  lookAt(g.player, 6, 0, -0.5);
  expect(/anchor/i.test(g.fork.tap()), "vine took on the deck");
  lookAt(g.player, 7.6, 0.8, -2.4);
  expect(/another/i.test(g.fork.tap()), "vine took on its own anchor");
  expect(!ent(g, "vine-span").body.isFixed(), "vine got fixed");
});

check("upper route: graft the vine to the east anchor, then walk across", () => {
  const g = fresh({ pos: [7.4, 0.05, -1.5], yaw: -Math.PI / 2 });
  run(g, 1);
  const vine = ent(g, "vine-span");
  lookAt(g.player, 8.15, 0.1, -1.5);
  const first = g.fork.tap();
  expect(g.fork.seated?.entity === vine, `first: ${first}`);
  lookAt(g.player, 14.4, 1.2, -2.4);
  const second = g.fork.tap();
  expect(vine.body.isFixed(), `vine not fixed: ${second}`);
  run(g, 0.5);
  face(g.player, 18, -1.5);
  let fell = false;
  run(g, 4, () => {
    if (g.player.events.length) fell = true;
    return g.player.position.x < 16 ? { forward: 1 } : {};
  });
  const p = g.player.position;
  expect(!fell && p.x > 15 && p.y > 1.2 && g.player.grounded, `ended at ${fmt(p)}, fell: ${fell}`);
});

let failed = 0;
for (const [ok, name] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
