// Headless checks for the opening. Run from the game folder: node tests/run-tests.mjs
// They drive the real player and physics code with scripted input, no browser needed.
import RAPIER from "../vendor/rapier.mjs";
import { GameWorld } from "../src/world.js";
import { Player } from "../src/player.js";
import { opening } from "../src/levels/opening.js";
import { greybox } from "./fixtures/greybox.js";
import { center } from "../src/levels/center.js";
import { wetCrown } from "../src/levels/wet-crown.js";
import { fallenPetal } from "../src/levels/fallen-petal.js";
import { LEVELS } from "../src/levels/index.js";
import { GraftingFork } from "../src/fork.js";
import { Run } from "../src/run.js";
import { interact } from "../src/interact.js";

const STEP = 1 / 60;
await RAPIER.init();

function fresh(spawn = greybox.spawn, level = greybox) {
  const world = new GameWorld(RAPIER, level);
  const player = new Player(world, spawn);
  const runState = new Run(world);
  const fork = new GraftingFork(world, player, runState);
  return { world, player, fork, run: runState };
}

// Turns the player to look straight at a world point.
function lookAt(player, x, y, z) {
  const e = player.eye;
  const dx = x - e.x, dy = y - e.y, dz = z - e.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}
const ent = (g, id) => g.world.entities.get(id);

function run(g, seconds, input = {}) {
  const { world, player } = g;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    player.update(STEP, typeof input === "function" ? input(i * STEP) : input);
    g.fork?.tick(STEP);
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
  run(g, 1.6);                                  // a loose piece grows into the other, as in Spark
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

check("graft: once fused, touching the same assembly again just lifts the tine", () => {
  const g = fresh({ pos: [2.9, 0.05, 3.6], yaw: 0 });
  run(g, 1);
  const a = ent(g, "crate-a"), b = ent(g, "crate-b");
  const at = e => { const t = g.world.worldPose(e).t; lookAt(g.player, t.x, 0.5, t.z); };
  at(a); g.fork.tap(); at(b); g.fork.tap();
  run(g, 1.6);                                  // the crate grows into the other, then they are one
  at(a); g.fork.tap();
  at(b);
  const msg = g.fork.tap();
  expect(/lift/i.test(msg) && !g.fork.seated, `got: ${msg}`);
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
  expect(/two fixed structures/i.test(second), `got: ${second}`);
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

check("rootworks: harvest the bloom, seal the sluice, cross the drained channel", () => {
  const g = fresh({ pos: [8.5, -4.95, 16.6], yaw: 0 });
  run(g, 0.5);
  const press = () => interact(g.world, g.player, g.fork, g.run);
  lookAt(g.player, 10.4, -4.3, 15.6);
  const early = press();
  expect(/split/i.test(early) && !g.run.state.sluiceSealed, `sealed without resin: ${early}`);
  // Walk to the bloom and harvest it.
  face(g.player, 3.8, 19.8);
  run(g, 3, () => (Math.hypot(g.player.position.x - 3.8, g.player.position.z - 19.8) > 0.4 ? { forward: 1 } : {}));
  lookAt(g.player, 3.2, -4.5, 20.5);
  const harvest = press();
  expect(g.run.knows.resin && g.run.resin === 5, `harvest: ${harvest}, resin ${g.run.resin}`);
  expect(!g.world.entities.get("resin-bloom").body, "bloom still there");
  run(g, 0.1);
  lookAt(g.player, 3.2, -4.5, 20.5);
  expect(!/Harvest/.test(press()), "harvested the same bloom twice");
  // Back to the sluice.
  face(g.player, 9.6, 16.4);
  run(g, 4, () => (Math.hypot(g.player.position.x - 9.6, g.player.position.z - 16.4) > 0.4 ? { forward: 1 } : {}));
  lookAt(g.player, 10.4, -4.3, 15.6);
  const seal = press();
  expect(g.run.state.sluiceSealed && g.run.resin === 4, `seal: ${seal}, resin ${g.run.resin}`);
  run(g, 0.1);
  face(g.player, 18, 18.5);
  run(g, 4, () => (g.player.position.x < 17.5 ? { forward: 1 } : {}));
  const p = g.player.position;
  expect(p.x > 16 && g.player.grounded, `ended at ${fmt(p)}`);
});

// Walks toward (x, z), jumping whenever a step is in the way, until close or out of time.
function climbTo(g, x, z, seconds = 4) {
  run(g, seconds, () => {
    const p = g.player.position;
    if (Math.hypot(p.x - x, p.z - z) < 0.35) return {};
    face(g.player, x, z);
    return { forward: 1, jump: true };
  });
}

check("mast climb: the hanging lift and bridge plank hang still until grafted", () => {
  const g = fresh({ pos: [18, 0.55, -3], yaw: 0 });
  run(g, 3);
  const lift = ent(g, "lift-segment").body.translation();
  const plank = ent(g, "bridge-plank").body.translation();
  expect(Math.abs(lift.y - 2.3) < 0.15 && Math.abs(lift.z + 7.92) < 0.15, `lift drifted to ${fmt(lift)}`);
  expect(Math.abs(plank.y - 2.55) < 0.15 && Math.abs(plank.z + 11.1) < 0.15, `plank drifted to ${fmt(plank)}`);
});

check("mast climb: the first ledge is too high without the step", () => {
  const g = fresh({ pos: [19.5, 0.55, -5.5], yaw: 0 });
  run(g, 0.5);
  climbTo(g, 22.5, -5.5, 3);
  run(g, 1);
  expect(g.player.position.y < 1.6, `got up to ${fmt(g.player.position)}`);
});

check("mast climb: step, lift and bridge take her to the Rain Mast", () => {
  const g = fresh({ pos: [18.5, 0.55, -5.5], yaw: 0 });
  run(g, 0.5);
  const press = () => interact(g.world, g.player, g.fork, g.run);
  // Beat 1: the step pushed against the ledge, fused to the terrace.
  const step = ent(g, "mast-step");
  g.world.place(step, { t: { x: 20.55, y: 0.9, z: -5.5 }, q: { x: 0, y: 0, z: 0, w: 1 } });
  run(g, 0.5);
  lookAt(g.player, 20.55, 1.0, -5.5);
  const s1 = press();
  lookAt(g.player, 20.0, 0.5, -5.0);
  const s2 = press();
  expect(step.body.isFixed(), `step not fixed: ${s1} / ${s2}`);
  climbTo(g, 22.6, -5.6, 4);
  expect(g.player.position.y > 2.8, `stuck below the first ledge at ${fmt(g.player.position)}`);
  // Beat 2: the lift locks level on its rail.
  climbTo(g, 22.5, -6.2, 2);
  lookAt(g.player, 22.5, 2.5, -7.92);
  const l1 = press();
  expect(g.fork.seated?.entity === ent(g, "lift-segment"), `lift seat: ${l1}`);
  lookAt(g.player, 21.3, 2.1, -5.5);
  const wrong = press();
  expect(/rails/.test(wrong), `lift on the ledge: ${wrong}`);
  lookAt(g.player, 21.5, 3.4, -7.95);
  const l2 = press();
  expect(ent(g, "lift-segment").body.isFixed(), `lift: ${l2}`);
  run(g, 0.2);
  climbTo(g, 22.5, -9.6, 4);
  expect(g.player.position.y > 4.4, `stuck below the gantry at ${fmt(g.player.position)}`);
  // Beat 3: the bridge plank swings out to the mast anchor.
  climbTo(g, 22.5, -10.5, 2);
  lookAt(g.player, 22.5, 3.75, -11.1);
  const b1 = press();
  expect(g.fork.seated?.entity === ent(g, "bridge-plank"), `plank seat: ${b1}`);
  lookAt(g.player, 21.0, 5.3, -13.4);
  const b2 = press();
  expect(ent(g, "bridge-plank").body.isFixed(), `plank: ${b2}`);
  run(g, 0.2);
  climbTo(g, 22.2, -14.6, 4);
  const p = g.player.position;
  expect(p.z < -13.5 && p.y > 5.2 && g.player.grounded, `didn't reach the mast platform: ${fmt(p)}`);
  // The console wakes the mast.
  lookAt(g.player, 21.4, 5.1, -15.4);
  const m = press();
  expect(g.run.state.mastReached, `console: ${m}`);
});

check("resin: a run starts with 3; each graft costs 1; a dry fork can't fuse", () => {
  const g = fresh({ pos: [2.9, 0.05, 3.6], yaw: 0 });
  run(g, 1);
  expect(g.run.resin === 3, `started with ${g.run.resin}`);
  g.run.resin = 0;
  const a = ent(g, "crate-a"), b = ent(g, "crate-b");
  const at = e => { const t = g.world.worldPose(e).t; lookAt(g.player, t.x, 0.5, t.z); };
  at(a); g.fork.tap(); at(b);
  const msg = g.fork.tap();
  expect(/dry/i.test(msg) && a.body !== b.body, `got: ${msg}`);
  g.run.resin = 2;
  g.fork.tap();
  run(g, 1.6);
  expect(a.body === b.body && g.run.resin === 1, `fuse with resin: resin ${g.run.resin}`);
});

check("pods: F stores one for +1 resin, E eats one for +40 health, never both", () => {
  const g = fresh({ pos: [-6, 0.05, 3.6], yaw: 0 });
  run(g, 0.5);
  const pod = ent(g, "pod-crash");
  lookAt(g.player, -6.6, 0.2, 4.6);
  g.run.health = 30;
  const msg = interact(g.world, g.player, g.fork, g.run);
  expect(g.run.health === 70 && !pod.body, `eat: ${msg}, health ${g.run.health}`);
  run(g, 0.1);
  expect(!interact(g.world, g.player, g.fork, g.run).includes("pod"), "ate the same pod twice");
  const g2 = fresh({ pos: [-6, 0.05, 3.6], yaw: 0 });
  run(g2, 0.5);
  lookAt(g2.player, -6.6, 0.2, 4.6);
  const stored = g2.run.store(ent(g2, "pod-crash"));
  expect(g2.run.resin === 4 && g2.run.health === 100, `store: ${stored}`);
});

check("blooms: +2 resin, and a full tank refuses", () => {
  const g = fresh();
  const bloom = ent(g, "resin-bloom");
  g.run.resin = 6;
  expect(/full/i.test(g.run.use(bloom)) && bloom.body, "full tank took the bloom");
  g.run.resin = 5;
  g.run.use(bloom);
  expect(g.run.resin === 6 && !bloom.body, `resin ${g.run.resin}`);
});

check("falling hurts; at zero she blacks out, wakes on firm footing and spills 2 resin", () => {
  const g = fresh();
  g.run.hurt(35, "fall");
  expect(g.run.health === 65 && g.run.condition === "winded", `health ${g.run.health} ${g.run.condition}`);
  g.run.hurt(35, "fall");
  expect(g.run.condition === "bleeding sap", g.run.condition);
  const outcome = g.run.hurt(35, "fall");
  expect(outcome === "blackout" && g.run.resin === 1 && g.run.health === 50, `${outcome}, resin ${g.run.resin}, health ${g.run.health}`);
});

check("prune: earned from the tool roll; Q does nothing before", () => {
  const g = fresh({ pos: [-0.6, 0.05, 2.6], yaw: 0 });
  run(g, 0.5);
  expect(g.fork.prune() === null, "pruned without the tool roll");
  lookAt(g.player, -0.6, 0.08, 1.2);
  const msg = interact(g.world, g.player, g.fork, g.run);
  expect(g.run.knows.prune, `tool roll: ${msg}`);
});

check("prune: cutting the grafted vine splits it; both halves hang from their posts", () => {
  const g = fresh({ pos: [7.4, 0.05, -1.5], yaw: -Math.PI / 2 });
  run(g, 1);
  g.run.knows.prune = true;
  lookAt(g.player, 8.15, 0.1, -1.5); g.fork.tap();
  lookAt(g.player, 14.4, 1.2, -2.4); g.fork.tap();
  run(g, 0.3);
  const before = g.run.resin;
  lookAt(g.player, 10.0, 0.25, -1.5);
  const msg = g.fork.prune();
  expect(g.run.resin === before - 1, `cut: ${msg}, resin ${before} -> ${g.run.resin}`);
  expect(!ent(g, "vine-span").body, "the whole vine is still there");
  const root = ent(g, "vine-span-root"), far = ent(g, "vine-span-far");
  expect(root && far, "no halves");
  run(g, 3);
  const r = root.body.translation(), f = far.body.translation();
  expect(r.y < -0.3 && Math.abs(r.x - 8.15) < 0.5, `root half at ${fmt(r)}`);
  expect(f.y < -0.5 && Math.abs(f.x - 13.8) < 0.9, `far half at ${fmt(f)}`);
});

check("prune: cutting a fused crate frees it; the rest stays", () => {
  const g = fresh({ pos: [2.9, 0.05, 3.6], yaw: 0 });
  run(g, 1);
  g.run.knows.prune = true;
  const a = ent(g, "crate-a"), b = ent(g, "crate-b");
  const at = e => { const t = g.world.worldPose(e).t; lookAt(g.player, t.x, 0.5, t.z); };
  at(a); g.fork.tap(); at(b); g.fork.tap();
  run(g, 0.2);
  at(b);
  const msg = g.fork.prune();
  expect(a.body !== b.body && !b.body.isFixed(), `cut: ${msg}`);
});

check("prune: the strangler curtain can be cut away to reach the nook", () => {
  const g = fresh({ pos: [19, -4.95, 17.4], yaw: 0 });
  run(g, 0.5);
  g.run.knows.prune = true;
  lookAt(g.player, 19, -4.2, 19.0);
  const msg = g.fork.prune();
  expect(!ent(g, "curtain-nook").body, `curtain: ${msg}`);
});

const centre = spawn => fresh(spawn ?? center.entries.gondola, center);

// --- The opening as rebuilt from the Spark scene -------------------------------------------------
const spark = (spawn = opening.spawn) => fresh(spawn, opening);

check("spark opening: Mara wakes standing on the crash deck", () => {
  const g = spark();
  run(g, 1);
  const p = g.player.position;
  expect(p.y > 12.5 && p.y < 13.2 && g.player.grounded, `at ${fmt(p)}`);
});

check("spark opening: the upper walkway leads from the deck to the broken span", () => {
  const g = spark({ pos: [1, 12.05, -6], yaw: 0 });
  run(g, 0.5);
  run(g, 2.6, { forward: 1 });
  const p = g.player.position;
  expect(p.z < -12 && p.y > 11.8, `walked to ${fmt(p)}`);
});

check("spark opening: sample the span's loose end, knit it to the timber post, walk across", () => {
  const g = spark({ pos: [1.2, 4.85, -24.0], yaw: 0 });
  run(g, 0.6);
  lookAt(g.player, 1.0, 5.0, -26.17);
  const first = g.fork.tap();
  expect(/sample/i.test(first) && g.fork.seated?.entity.piece.id === "vine-span", `first: ${first}`);
  // back up on the walkway by the post (the sample lasts 20 s)
  g.player.body.setTranslation({ x: 1.6, y: 12.95, z: -18.4 }, true);
  run(g, 0.4);
  lookAt(g.player, 2.0, 12.6, -19.6);
  const second = g.fork.tap();
  expect(/taut/i.test(second), `second: ${second}`);
  run(g, 0.2);
  g.player.yaw = 0; g.player.pitch = 0;
  g.player.body.setTranslation({ x: 1, y: 12.95, z: -19.5 }, true);
  run(g, 0.3);
  run(g, 4.5, { forward: 1 });
  const p = g.player.position;
  expect(p.z < -30.5 && p.y > 11.5, `crossing ended at ${fmt(p)}`);
});

check("spark opening: harvest the rootworks bloom, seal the sluice, the passage drains", () => {
  const g = spark({ pos: [-12.6, 4.05, -10], yaw: Math.PI / 2 });
  run(g, 0.6);
  lookAt(g.player, -14.25, 4.85, -10);
  const harvest = interact(g.world, g.player, g.fork, g.run);
  expect(g.run.knows.resin, `harvest: ${harvest}`);
  g.player.body.setTranslation({ x: -10.4, y: 4.95, z: -17.2 }, true);
  run(g, 0.4);
  lookAt(g.player, -10.75, 5.2, -17.2);
  const seal = interact(g.world, g.player, g.fork, g.run);
  expect(g.run.state.sluiceSealed && !ent(g, "flood-barrier").collider, `seal: ${seal}`);
});

check("spark opening: sealing the lift bladder sends the root lift up with her", () => {
  const g = spark({ pos: [-5.5, 2.45, -46.3], yaw: 0 });
  run(g, 0.5);
  g.run.knows.resin = true;
  const leak = ent(g, "lift-leak");
  const t = leak.body.translation();
  g.player.yaw = Math.atan2(-(t.x - g.player.eye.x), -(t.z - g.player.eye.z));
  lookAt(g.player, t.x, t.y, t.z);
  const msg = interact(g.world, g.player, g.fork, g.run);
  expect(g.run.state.liftPowered, `seal: ${msg}`);
  for (let i = 0; i < 60 * 6; i += 1) { g.run.liftStep(STEP, g.player); g.player.update(STEP, {}); g.world.step(STEP); }
  const p = g.player.position;
  expect(p.y > 11, `rode to ${fmt(p)}`);
});

check("spark opening: step, lift segment and plank fuse in place; the mast wakes on arrival", () => {
  const g = spark({ pos: [3.8, 12.05, -42.6], yaw: 0 });
  run(g, 1);
  for (const [prop, anchor] of [["mast-step", "mast-housing"], ["lift-segment", "mast-housing"], ["bridge-plank", "mast-anchor"]]) {
    const a = ent(g, prop), b = ent(g, anchor);
    const ta = g.world.worldPose(a).t, tb = b.body.translation();
    g.player.body.setTranslation({ x: (ta.x + tb.x) / 2, y: Math.max(ta.y, 12.05) + 0.1, z: (ta.z + tb.z) / 2 + 1.0 }, true);
    run(g, 0.2);
    lookAt(g.player, ta.x, ta.y, ta.z); g.fork.tap();
    lookAt(g.player, tb.x, tb.y, tb.z); const msg = g.fork.tap();
    run(g, 0.2);
    expect(g.world.isFixed(a), `${prop} not fused to ${anchor}: ${msg}`);
  }
  g.player.body.setTranslation({ x: 1.0, y: 14.2, z: -48.0 }, true);
  run(g, 0.3);
  g.run.noteStrand(g.player.position);
  expect(g.run.state.mastReached, "mast didn't wake");
});

check("calyx center: Mara arrives on the Firstbloom platform and walks the civic avenue to the ring", () => {
  const g = centre();
  run(g, 0.6);
  expect(g.player.grounded && g.player.position.y > 12.4, `spawn ${fmt(g.player.position)}`);
  run(g, 6, () => (g.player.position.z > 12 ? { forward: 1 } : {}));
  const p = g.player.position;
  expect(p.z < 13 && p.y > 12.4, `didn't reach the ring: ${fmt(p)}`);
});

check("calyx center: sample the hanging moat span, knit it to the ring anchor, cross to the island", () => {
  const g = centre({ pos: [0.6, 12.05, 9.9], yaw: 0 });
  run(g, 0.5);
  lookAt(g.player, 0, 11.24, 8.54);
  const a = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "moat-span"), `sample: ${a}`);
  lookAt(g.player, 1.2, 12.6, 9.4);
  const b = g.fork.tap();
  expect(!ent(g, "moat-span").body && g.world.entities.get("moat-span-knit"), `knit: ${b}`);
  run(g, 0.2);
  face(g.player, 0, 2);
  run(g, 3, { forward: 1 });
  const p = g.player.position;
  expect(p.z < 4.6 && p.y > 12.4, `didn't cross: ${fmt(p)}`);
});

check("calyx center: the Archive door opens only after prune, divert, trace and resin, in order", () => {
  const g = centre({ pos: [0, 12.05, 5.2], yaw: 0 });
  run(g, 0.5);
  g.run.resin = 6;
  const seam = ent(g, "counterweight-seam"), door = ent(g, "archive-door");
  expect(/strangler/i.test(g.run.use(door)), "door didn't mention the strangler seal");
  g.run.knows.prune = true;
  lookAt(g.player, 0, 13.8, 3.85);
  const cut = g.fork.prune();
  run(g, 1);
  expect(!g.world.entities.get("strangler-seal")?.body, `prune: ${cut}`);
  expect(/floodgate/i.test(g.run.use(door)), "door didn't mention the floodgate");
  g.run.knows.divert = true;
  g.run.use(ent(g, "archive-cistern"));
  const led = g.run.use(ent(g, "sluice-channel"));
  expect(!ent(g, "floodgate").body && g.run.flags.floodgateDrained, `divert: ${led}`);
  g.run.knows.trace = true;
  const traced = g.run.use(seam);
  expect(g.run.state.seamTraced && !g.run.state.doorOpen, `trace: ${traced}`);
  const set = g.run.use(seam);
  expect(g.run.state.doorOpen && !ent(g, "archive-door").body, `resin: ${set}`);
});

check("calyx center: loose crates won't reach the clerestory; grown into a stack, they do", () => {
  const climb = (g, secs) => {
    let inside = false;
    run(g, secs, () => {
      const p = g.player.position;
      if (p.z > -3.6 && p.y > 14.3) { inside = true; return {}; }
      const t = p.y < 12.9 ? [-0.1, -4.6] : p.y < 13.9 ? [0.9, -4.5] : [0.2, -2.6];
      face(g.player, t[0], t[1]);
      return { forward: 1, jump: true };
    });
    return inside;
  };
  const loose = centre({ pos: [0, 12.05, -6.8], yaw: Math.PI });
  run(loose, 1);
  expect(!climb(loose, 5), "climbed in over loose crates");

  const g = centre({ pos: [0, 12.05, -6.8], yaw: Math.PI });
  run(g, 1);
  g.run.resin = 6;
  lookAt(g.player, -0.9, 12.1, -5.1);
  const s1 = g.fork.tap();
  lookAt(g.player, 0.9, 13.02, -5.0);
  const t1 = g.fork.tap();
  run(g, 1.8);
  lookAt(g.player, -2.1, 12.52, -4.6);
  const s2 = g.fork.tap();
  lookAt(g.player, 0.4, 12.52, -4.6);
  const t2 = g.fork.tap();
  run(g, 1.8);
  const c3 = g.world.worldPose(ent(g, "crate-3")).t, c2 = g.world.worldPose(ent(g, "crate-2")).t;
  expect(c3.y > 13.2 && Math.abs(c2.x + 0.1) < 0.3, `stack: crate-3 ${fmt(c3)} crate-2 ${fmt(c2)} | ${s1} | ${t1} | ${s2} | ${t2}`);
  g.player.body.setTranslation({ x: 0, y: 12.95, z: -6.8 }, true);
  run(g, 0.3);
  expect(climb(g, 8), `never got in: ${fmt(g.player.position)}`);
  run(g, 1.5);
  face(g.player, 0, -2.2);
  run(g, 2, () => (g.player.position.z < -3.0 ? { forward: 1 } : {}));
  g.player.body.setTranslation({ x: 0, y: 12.95, z: -1.0 }, true);
  run(g, 0.5);
  const msg = g.run.use(ent(g, "ledgers"));
  expect(g.run.state.ending === "window", `ledgers: ${msg}`);
});

check("calyx center: walking into a petal gate's mouth loads that district", () => {
  const g = centre({ pos: [-15, 12.05, 6], yaw: -Math.PI / 2 });
  run(g, 0.5);
  face(g.player, -20, 6);
  let to = null;
  run(g, 3, () => {
    g.run.noteStrand(g.player.position);
    for (const e of g.run.events) if (e.type === "travel") to = e.to;
    return to ? {} : { forward: 1 };
  });
  expect(to === "wet-crown", `travel: ${to} at ${fmt(g.player.position)}`);
});

check("calyx center: the Dead Head span knits to the root knot and carries Mara to the withdrawn bridge", () => {
  const g = centre({ pos: [0.5, 12.05, -18.0], yaw: Math.PI });
  run(g, 0.5);
  lookAt(g.player, 0, 11.24, -19.46);
  const a = g.fork.tap();
  lookAt(g.player, 1, 12.5, -18.6);
  const b = g.fork.tap();
  expect(g.world.entities.get("dh-span-knit"), `knit: ${a} | ${b}`);
  run(g, 0.2);
  face(g.player, 0, -26);
  run(g, 3, () => (g.player.position.z > -23.8 ? { forward: 1 } : {}));
  const P = g.player.position, R = g.world.RAPIER;
  const blk = [0.2, 0.9, 1.6].map(dy => { const h = g.world.physics.castRay(new R.Ray({ x: P.x, y: P.y - 0.8 + dy, z: P.z }, { x: 0, y: 0, z: -1 }), 3, true, undefined, undefined, g.player.collider); return h ? (g.world.byCollider.get(h.collider.handle)?.piece.id ?? "?") + "@" + h.timeOfImpact?.toFixed?.(2) : "-"; });
  expect(P.z < -23.5 && P.y > 12.4, `didn't cross: ${fmt(P)} blocked by ${blk.join(", ")}`);
});

check("wet crown: a crew pass starts the crew lift; the records and the cut brace go up on the board; the monsoon breaks", () => {
  const g = fresh(wetCrown.entries.center, wetCrown);
  run(g, 0.5);
  const u = id => g.run.use(ent(g, id));
  expect(/crew pass/i.test(u("wc-lift-gate")) && !g.run.state.wc.liftCalled, "lift ran without a pass");
  u("wc-toolbox");
  u("wc-lift-gate");
  const y0 = g.world.worldPose(ent(g, "wc-crew-lift")).t.y;
  run(g, 10, (t) => { g.run.liftStep(1 / 60, g.player); return {}; });
  const y1 = g.world.worldPose(ent(g, "wc-crew-lift")).t.y;
  expect(y1 > y0 + 8, `crew lift ${y0.toFixed(1)} -> ${y1.toFixed(1)}`);
  u("wc-brace-lower");
  u("wc-plan"); u("wc-ledger");
  expect(!ent(g, "wc-ledger").body, "ledger not taken");
  const posted = u("wc-board");
  expect(g.run.state.wc.exposed, `exposed: ${posted}`);
  u("wc-winch-drum");
  u("wc-board");
  expect(g.run.state.goals?.["wet-crown"] && g.run.events.some(e => e.type === "card" && /MONSOON/.test(e.title)), "no monsoon card");
});

check("wet crown: Divert is learned at the garden planter; the spring feeds the shelter line or the crew trough, never both", () => {
  const g = fresh(wetCrown.entries.center, wetCrown);
  run(g, 0.5);
  g.run.resin = 6;
  const u = id => g.run.use(ent(g, id));
  u("wc-spring");
  const cal = u("wc-planter");
  expect(g.run.knows.divert && g.run.resin === 6, `calibrate: ${cal}`);
  u("wc-spring"); u("wc-shelter-line");
  expect(g.run.flags.wcShelter && g.run.resin === 4, "shelter line not watered");
  u("wc-spring");
  const second = u("wc-trough");
  expect(!g.run.flags.wcTrough && /both/i.test(second), `trough: ${second}`);
  g.run.sample = null;
  u("wc-cistern"); u("wc-root-bed");
  expect(g.run.state.wc.watered, "root bed not soaked");
});

check("wet crown: the old grove span knits from the grove shelf to the hidden walkway", () => {
  const slat = ent(fresh(wetCrown.entries.center, wetCrown), "wc-grove-span").piece.pos;
  const g = fresh({ pos: [slat[0] - 1.2, 11.75, slat[2] + 1.2], yaw: 0 }, wetCrown);
  run(g, 0.5);
  g.run.resin = 3;
  lookAt(g.player, slat[0], slat[1], slat[2]);
  const a = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "wc-grove-span"), `sample: ${a} at ${fmt(g.player.position)}`);
  g.player.body.setTranslation({ x: -17.0, y: 18.95, z: -7.6 }, true);
  run(g, 0.4);
  lookAt(g.player, -17.82, 18.6, -6.93);
  const b = g.fork.tap();
  expect(g.world.entities.get("wc-grove-span-knit") && g.run.state.wc.groveOpen, `knit: ${b}`);
});

check("wet crown: cutting the crew gangway anchor cuts the gangway", () => {
  const g = fresh({ pos: [11.6, 18.05, 14.2], yaw: 0 }, wetCrown);
  run(g, 0.5);
  g.run.knows.prune = true; g.run.resin = 3;
  lookAt(g.player, 10.13, 18.3, 15.46);
  const cut = g.fork.prune();
  expect(g.run.state.wc?.gangwayCut, `gangway: ${cut}`);
});

check("fallen petal: the listening stump teaches Trace; the cut root span takes only on the ghost anchor Trace reveals", () => {
  const g = fresh(fallenPetal.entries.center, fallenPetal);
  run(g, 0.5);
  g.run.resin = 6;
  const learned = g.run.use(ent(g, "fp-stump"));
  expect(g.run.knows.trace, `stump: ${learned}`);
  climbTo(g, -1.5, 29, 3);
  climbTo(g, -6.5, 29, 3);
  climbTo(g, -6.5, 18.2, 4);
  const slat = ent(g, "fp-root-span").piece.pos;
  lookAt(g.player, slat[0], slat[1], slat[2]); g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "fp-root-span"), `didn't seat on the root span at ${fmt(g.player.position)}`);
  lookAt(g.player, -5.4, 12.6, 17.0);
  const before = g.fork.tap();
  expect(!g.world.entities.get("fp-root-span-knit"), `took before Trace: ${before}`);
  const pulse = g.run.trace(g.player.eye);
  expect(!ent(g, "fp-ghost-anchor").hidden && !ent(g, "fp-ghost-strand").hidden, `trace: ${pulse}`);
  run(g, 0.1);
  if (!g.fork.seated) { lookAt(g.player, slat[0], slat[1], slat[2]); g.fork.tap(); }
  lookAt(g.player, -5.4, 12.6, 17.0);
  const after = g.fork.tap();
  expect(g.world.entities.get("fp-root-span-knit"), `after Trace: ${after}`);
  run(g, 0.3);
  const walkTo = (x, z, t) => run(g, t, () => { g.run.noteStrand(g.player.position); const p = g.player.position; if (Math.hypot(p.x - x, p.z - z) < 0.35) return {}; face(g.player, x, z); return { forward: 1 }; });
  walkTo(-6.5, 8, 6);
  walkTo(-6.5, -2, 5);
  walkTo(-4, -4, 3);
  expect(g.player.position.z < -1 && g.player.grounded && g.run.state.goals?.["fallen-petal"] === "root", `didn't reach the yard by the root way: ${fmt(g.player.position)}`);
});

check("fallen petal: the civic walkway is cut past the barrier, as in Spark", () => {
  const g = fresh(fallenPetal.entries.center, fallenPetal);
  run(g, 0.5);
  climbTo(g, 0, 4, 8);
  expect(!(g.player.position.z < 6.5 && g.player.position.y > 11.5), `crossed the cut at ${fmt(g.player.position)}`);
});

const L = id => LEVELS[id];
const enterAt = (id, pos, yaw = 0) => fresh({ pos, yaw }, L(id));

check("every district: Mara arrives standing, and the gate back to Calyx Center is in reach", () => {
  for (const id of ["wet-crown", "fallen-petal", "strangler-ward", "dead-head", "firstbloom", "thornwood"]) {
    const g = fresh(L(id).entries.center, L(id));
    run(g, 1);
    expect(g.player.grounded && Math.abs(g.player.position.y - (L(id).entries.center.pos[1] + 0.8)) < 0.15, `${id}: arrived at ${fmt(g.player.position)}`);
    const gate = ent(g, `${id}-gate`) ?? ent(g, "exit-center");
    expect(gate && (gate.piece.travel ?? gate.piece.exit).to === "center", `${id}: no gate back`);
  }
  for (const id of Object.keys(LEVELS).filter(k => !["opening", "center"].includes(k))) {
    expect(center.entries[`gate-${id}`], `center has no return point for ${id}`);
  }
});

const swWalk = (g, x, z, t) => run(g, t, () => { g.run.noteStrand(g.player.position); const p = g.player.position; if (Math.hypot(p.x - x, p.z - z) < 0.35) return {}; face(g.player, x, z); return { forward: 1 }; });

check("strangler ward: the causeway gate holds without a pass; clearing the signal mirror draws the guard off", () => {
  const g = enterAt("strangler-ward", [0.8, 12.05, 6.2], Math.PI);
  run(g, 0.5);
  expect(/no pass/i.test(g.run.use(ent(g, "sw-gate"))) && ent(g, "sw-gate").body, "gate opened without a pass");
  swWalk(g, 0, -5, 3);
  expect(g.player.position.z > 2.5, `walked through the gate to ${fmt(g.player.position)}`);
  g.run.knows.prune = true; g.run.resin = 3;
  g.player.body.setTranslation({ x: 4.4, y: 12.95, z: 11.8 }, true); run(g, 0.3);
  lookAt(g.player, 4.4, 14.1, 13.25);
  const cut = g.fork.prune();
  expect(g.run.state.sw?.mirror && !ent(g, "sw-gate")?.body, `mirror: ${cut}`);
  g.player.body.setTranslation({ x: 0.8, y: 12.95, z: 6.2 }, true); run(g, 0.3);
  swWalk(g, 0.6, -5, 4); swWalk(g, 0, -20, 6); swWalk(g, -2, -26, 3);
  expect(g.run.state.goals?.["strangler-ward"] === "civic", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
});

check("strangler ward: a crew pass from the Wet Crown opens the causeway gate", () => {
  const g = enterAt("strangler-ward", [0.8, 12.05, 6.2], Math.PI);
  run(g, 0.5);
  g.run.state.wc = { hasPass: true };
  const msg = g.run.use(ent(g, "sw-gate"));
  expect(!ent(g, "sw-gate")?.body && /pass/i.test(msg), `gate: ${msg}`);
});

check("strangler ward: prune the market stair curtain and the archive's root seal to reach the yard", () => {
  const g = enterAt("strangler-ward", [8.0, 12.05, -0.4], Math.PI);
  run(g, 0.5);
  g.run.knows.prune = true; g.run.resin = 4;
  lookAt(g.player, 8, 13.2, -2);
  g.fork.prune();
  expect(g.run.state.sw?.stair, "stair curtain still up");
  swWalk(g, 8, -19.9, 7);
  lookAt(g.player, 8, 13.2, -21.6);
  g.fork.prune();
  expect(g.run.state.sw?.door, `root seal still up at ${fmt(g.player.position)}`);
  swWalk(g, 8, -24, 2); swWalk(g, -2, -27, 4);
  expect(g.run.state.goals?.["strangler-ward"] === "root", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
});

check("strangler ward: Divert drains the cistern walk to the archive's west door; the records end the slice", () => {
  const g = enterAt("strangler-ward", [-10.6, 12.05, 4.2], Math.PI);
  run(g, 0.5);
  g.run.knows.divert = true; g.run.resin = 6;
  swWalk(g, -11.5, -6, 3);
  expect(g.player.position.z > 1.5, "walked through the flood");
  g.run.use(ent(g, "sw-cistern"));
  const msg = g.run.use(ent(g, "sw-channel"));
  run(g, 0.1);
  expect(g.run.state.sw?.cistern, `divert: ${msg}`);
  swWalk(g, -11.5, -21, 8); swWalk(g, -4, -28, 4);
  expect(g.run.state.goals?.["strangler-ward"] === "cistern", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
  g.run.use(ent(g, "sw-records"));
  expect(g.run.events.some(e => e.type === "card" && e.title === "THE TURNING ARCHIVE"), "no archive card");
});

check("strangler ward: freeing the weaver and cutting the survey bridge are optional, and drop the bridge", () => {
  const g = enterAt("strangler-ward", [-2.2, 12.05, 11.6], 0);
  run(g, 0.5);
  g.run.knows.prune = true; g.run.resin = 4;
  lookAt(g.player, -2.2, 13.0, 13.35);
  g.fork.prune();
  expect(g.run.state.sw?.weaver, "weaver not freed");
  g.player.body.setTranslation({ x: 10.0, y: 12.95, z: 1.6 }, true); run(g, 0.3);
  lookAt(g.player, 11.2, 12.8, 1.6);
  g.fork.prune();
  run(g, 2);
  const deck = ent(g, "sw-survey-deck").body?.translation();
  expect(g.run.state.sw?.survey && (!deck || deck.y < 11), `survey: ${deck && fmt(deck)}`);
});

check("dead head: the hanging root span knits only to the living root knot", () => {
  const g = enterAt("dead-head", [0.2, 12.05, 27.5], Math.PI);
  run(g, 0.5);
  g.run.resin = 3;
  const s = ent(g, "dh-span").piece.pos;
  lookAt(g.player, s[0], s[1], s[2]);
  const a = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "dh-span"), `sample: ${a} at ${fmt(g.player.position)}`);
  lookAt(g.player, 1.1, 12.6, 27.4);
  const b = g.fork.tap();
  expect(g.world.entities.get("dh-span-knit"), `knit: ${b}`);
});

check("dead head: the fallen trunk rolls out unfused, holds once fused to the root way, and leads to the Last Garden", () => {
  const g = enterAt("dead-head", [0, 12.05, 15.5], Math.PI);
  run(g, 1);
  let fell = false;
  run(g, 4, () => { if (g.player.events.length) fell = true; return g.player.position.z > 6 && !fell ? { forward: 1, jump: true } : {}; });
  expect(fell || g.player.position.y < 11, `crossed an unfused trunk to ${fmt(g.player.position)}`);
  const g2 = enterAt("dead-head", [0, 12.05, 14.2], Math.PI);
  run(g2, 1);
  g2.run.resin = 3;
  const t = ent(g2, "dh-trunk").body.translation();
  lookAt(g2.player, t.x, t.y + 0.1, 12.4); const a = g2.fork.tap();
  lookAt(g2.player, 0.6, 12.0, 13.6); const fused = g2.fork.tap();
  expect(ent(g2, "dh-trunk").body.isFixed(), `fuse: ${a} / ${fused}`);
  run(g2, 0.2);
  let fell2 = false;
  run(g2, 5, () => { if (g2.player.events.length) fell2 = true; g2.run.noteStrand(g2.player.position); face(g2.player, 0, 5); return g2.player.position.z > 5.5 && !fell2 ? { forward: 1, jump: true } : {}; });
  expect(!fell2 && g2.player.position.z < 6 && g2.run.state.goals?.["dead-head"], `fused trunk: ${fmt(g2.player.position)}`);
});

check("dead head: Drain is learned at the withered ring; drained plants brown for good", () => {
  const g = enterAt("dead-head", [0, 12.05, 6.5], Math.PI);
  run(g, 0.5);
  g.run.health = 40;
  expect(g.run.store(ent(g, "dh-plant-1")) === null, "drained before learning");
  g.run.use(ent(g, "dh-lesson"));
  const msg = g.run.store(ent(g, "dh-plant-1"));
  expect(g.run.health === 75, `drain: ${msg}, health ${g.run.health}`);
  expect(/brown/i.test(g.run.store(ent(g, "dh-plant-1"))) && g.run.health === 75, "drained the same plant twice");
});

check("firstbloom: the civic span takes only at a brass-stamped anchor, then carries Mara to the overlook", () => {
  const g = enterAt("firstbloom", [0.6, 12.05, 11.0], Math.PI);
  run(g, 0.5);
  g.run.resin = 3;
  lookAt(g.player, 0, 11.24, 12.46);
  const a = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "fb-span"), `sample: ${a}`);
  lookAt(g.player, 1.1, 12.0, 11.0);
  const plain = g.fork.tap();
  expect(!g.world.entities.get("fb-span-knit"), `took on the deck: ${plain}`);
  lookAt(g.player, 1.1, 12.6, 11.6);
  const stamped = g.fork.tap();
  expect(g.world.entities.get("fb-span-knit"), `stamped: ${stamped}`);
  run(g, 0.2);
  face(g.player, 0, 30);
  run(g, 6, () => { g.run.noteStrand(g.player.position); return g.player.position.z < 30 ? { forward: 1 } : {}; });
  expect(g.run.state.goals?.firstbloom === "civic", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
});

check("firstbloom: the root way opens only to Prune, through both ornamental curtains", () => {
  const g = enterAt("firstbloom", [-9, 12.05, 10.5], Math.PI);
  run(g, 0.5);
  run(g, 2, { forward: 1 });
  expect(g.player.position.z < 13.6, `walked through the curtain to ${fmt(g.player.position)}`);
  g.run.knows.prune = true; g.run.resin = 3;
  lookAt(g.player, -9, 13, 14);
  const cut = g.fork.prune();
  run(g, 1);
  expect(!ent(g, "fb-curtain-way").body, `curtain: ${cut}`);
  run(g, 6, () => { g.run.noteStrand(g.player.position); return g.player.position.z < 30.6 ? { forward: 1 } : {}; });
  face(g.player, -6, 33);
  lookAt(g.player, -6, 13, 32);
  const cut2 = g.fork.prune();
  run(g, 1);
  face(g.player, 0, 32);
  run(g, 3, () => { g.run.noteStrand(g.player.position); return { forward: 1 }; });
  expect(g.run.state.goals?.firstbloom === "root", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)} | ${cut2}`);
});

check("thornwood: each registered briar needs a writ from the desk; two writs open the walkway to the Court square", () => {
  const g = enterAt("thornwood", [0, 12.05, 23.2], Math.PI);
  run(g, 0.5);
  g.run.resin = 4;
  expect(/shears/i.test(g.run.use(ent(g, "tw-desk"))), "clerk sold a writ without Prune");
  g.run.knows.prune = true;
  lookAt(g.player, 0, 13.2, 21);
  expect(/writ/i.test(g.fork.prune()) && ent(g, "tw-briar-civic-1").body, "cut without a writ");
  g.run.use(ent(g, "tw-desk")); g.run.use(ent(g, "tw-desk"));
  expect(g.run.writs === 2 && g.run.resin === 2, `writs: ${g.run.writs}, resin ${g.run.resin}`);
  const cut = g.fork.prune();
  expect(!ent(g, "tw-briar-civic-1").body && g.run.writs === 1, `covered cut: ${cut}`);
  const walk = (x, z, t) => run(g, t, () => { g.run.noteStrand(g.player.position); const p = g.player.position; if (Math.hypot(p.x - x, p.z - z) < 0.35) return {}; face(g.player, x, z); return { forward: 1 }; });
  walk(0, 17, 3);
  lookAt(g.player, 0, 13.2, 15);
  const cut2 = g.fork.prune();
  expect(!ent(g, "tw-briar-civic-2").body && g.run.writs === 0, `second cut: ${cut2}`);
  walk(0, 6, 5); walk(-2.5, 3, 2);
  expect(g.run.state.goals?.thornwood === "civic", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
});

check("thornwood: the smugglers' span knits to the unregistered root knot, and the root way skips every writ", () => {
  const g = enterAt("thornwood", [-6.3, 12.05, 20.5], Math.PI);
  run(g, 0.5);
  g.run.resin = 3;
  const s = ent(g, "tw-span").piece.pos;
  lookAt(g.player, s[0], s[1], s[2]);
  const a = g.fork.tap();
  expect(g.fork.seated?.entity === ent(g, "tw-span"), `sample: ${a}`);
  lookAt(g.player, -5.4, 12.6, 20.4);
  const b = g.fork.tap();
  expect(g.world.entities.get("tw-span-knit") && g.run.writs === 0, `knit: ${b}`);
  run(g, 0.3);
  const walk = (x, z, t) => run(g, t, () => { g.run.noteStrand(g.player.position); const p = g.player.position; if (Math.hypot(p.x - x, p.z - z) < 0.35) return {}; face(g.player, x, z); return { forward: 1 }; });
  walk(-6.5, 8, 6); walk(-4, 3, 3);
  expect(g.run.state.goals?.thornwood === "root", `goal: ${JSON.stringify(g.run.state.goals)} at ${fmt(g.player.position)}`);
});

let failed = 0;
for (const [ok, name] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
