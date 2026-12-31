// Browser entry point: loads physics, runs the game loop, and moves Mara between districts.
import RAPIER from "rapier";
import { GameWorld } from "./world.js";
import { Player } from "./player.js";
import { View } from "./view.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { GraftingFork } from "./fork.js";
import { Run, FALL_DAMAGE } from "./run.js";
import { interact, interactPrompt, store } from "./interact.js";
import { Sound } from "./audio.js";
import { playIntro } from "./intro.js";
import { LEVELS } from "./levels/index.js";

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

async function start() {
  await RAPIER.init();
  const canvas = document.getElementById("game");
  const sound = new Sound();
  const view = new View(canvas, sound);
  const input = new Input(canvas);
  const hud = new Hud();
  const run = new Run(null);
  run.districts = new Set(Object.keys(LEVELS));

  // The current district: world, player and fork are rebuilt on each move; the run carries over.
  let level, world, player, fork;
  function enter(id, entryName) {
    level = LEVELS[id];
    world = new GameWorld(RAPIER, level);
    const entry = level.entries?.[entryName] ?? level.entries?.start ?? level.spawn ?? Object.values(level.entries ?? {})[0];
    player = new Player(world, entry);
    run.enter(world);
    fork = new GraftingFork(world, player, run);
    view.load(world, level);
    const done = id === "opening" ? run.state.mastReached : id === "center" ? run.state.ending : run.state.goals?.[id];
    hud.setObjective(done ? level.objectiveDone : level.objective, done ? level.objectiveDoneDetail : level.objectiveDetail);
    window.calyx = { world, player, view, fork, run, level, enter };
  }
  // A link can open straight into an area for checking, e.g. index.html#area=thornwood.
  const linked = /area=([a-z-]+)/.exec(window.location.hash)?.[1];
  enter(LEVELS[linked] ? linked : "opening", "start");

  const startScreen = document.getElementById("start-screen");
  const pauseHint = document.getElementById("pause-hint");
  let running = false;
  let travelTo = null;

  const begin = () => {
    startScreen.hidden = true;
    sound.start();
    input.lock();
    playIntro({
      onFlare: () => view.flare(),
      onDone: () => {
        running = true;
        hud.toast("WASD move · mouse look · E graft or use · F store · Space jump · Shift sprint", 6);
      }
    });
  };
  document.getElementById("start-button").addEventListener("click", begin);
  canvas.addEventListener("click", () => running && input.lock());
  document.addEventListener("pointerlockchange", () => {
    pauseHint.hidden = !running || document.pointerLockElement === canvas;
  });
  document.getElementById("loading").hidden = true;
  document.getElementById("start-button").disabled = false;

  function step(sample) {
    run.liftStep(STEP, player);
    player.update(STEP, sample);
    if (sample.prune) {
      const msg = fork.prune();
      if (msg) hud.toast(msg);
      if (msg && !fork.events.some(e => e.type === "pruned")) sound.play("refuse");
    }
    if (sample.store) { const msg = store(world, player, run); if (msg) hud.toast(msg); }
    if (sample.trace) { const msg = run.trace(player.eye); if (msg) hud.toast(msg); }
    run.tick(STEP);
    const faded = fork.tick(STEP);
    if (faded) hud.toast(faded);
    run.noteStrand(player.position);
    if (sample.use) {
      hud.toast(interact(world, player, fork, run));
      sound.play(fork.events.length || run.events.length ? "tap" : "refuse");
    }
    world.step(STEP);
  }

  function afterSteps(dt) {
    for (const event of player.events.splice(0)) {
      if (event.type !== "fell") continue;
      const outcome = run.hurt(FALL_DAMAGE, "fall");
      if (outcome !== "blackout") hud.toast("You catch yourself on firmer footing. Something tore.");
    }
    const forkEvents = fork.events.splice(0);
    for (const e of forkEvents) sound.play({ fused: "graft", seated: "seat", pruned: "cut", strand: "graft", growing: "graft" }[e.type]);
    if (forkEvents.some(e => ["seated", "fused", "strand", "growing"].includes(e.type))) view.jab();
    if (forkEvents.some(e => e.type === "pruned")) view.shear();
    view.carrying = !!run.sample;
    view.handleForkEvents(forkEvents);

    const runEvents = run.events.splice(0);
    for (const e of runEvents) sound.play({ harvest: "harvest", drain: "seal", hurt: "hurt", learned: "seat", "door-open": "seal",
      trace: "seat", diverted: "seal", drained: "harvest", sampled: "tap", story: "seat" }[e.type]);
    for (const e of runEvents) {
      if (e.type === "objective-done") hud.setObjective(level.objectiveDone, level.objectiveDoneDetail);
      if (e.type === "blackout") {
        hud.blackout();
        hud.toast(e.spilled ? `You black out. You come to on firm footing; ${e.spilled} resin spilled.` : "You black out. You come to on firm footing.", 5);
      }
      if (e.type === "travel") travelTo = e;
      if (e.type === "ending") showEnding(e.route);
      if (e.type === "waited") hud.card(`${level.name}: after the monsoon`, e.lines);
      if (e.type === "card") hud.card(e.title, e.lines);
      if (e.type === "toast") hud.toast(e.text);
      if (e.type === "objective") hud.setObjective(e.title, e.detail);
    }
    for (const e of world.events) if (e.type === "withered") run.markGone(e.entity.piece.id);
    view.handleWorldEvents(world.events.splice(0));
    view.handleRunEvents(runEvents);
    hud.setPrompt(interactPrompt(world, player, fork, run));
    hud.setForkStatus(run.sample ? `Carrying: ${run.sample.name}` : fork.status, run.resinText);
    hud.setVitality(run.health, run.condition);
    hud.update(dt);

    if (travelTo) {
      const { to, entry } = travelTo;
      travelTo = null;
      hud.blackout();
      setTimeout(() => enter(to, entry), 350);
    }
  }

  function showEnding(route) {
    const card = document.getElementById("ending");
    document.getElementById("ending-route").textContent = route === "door"
      ? "You came in by the door: every verb, in its turn."
      : "You came in by the clerestory, on a staircase of fused crates.";
    card.hidden = false;
    running = false;
    document.exitPointerLock?.();
  }
  document.getElementById("replay-button").addEventListener("click", () => window.location.reload());

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (running) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
        step(input.sample(STEP));
        acc -= STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS_PER_FRAME) acc = 0;
      afterSteps(dt);
    }
    view.render(player, fork, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // When this page is hosted as a Claude artifact, a new version reloads it: put Mara back where she was.
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ level: level.id, pos: player.position, yaw: player.yaw, pitch: player.pitch }));
  hot?.ready?.(saved => {
    if (!saved?.pos) return;
    if (saved.level && saved.level !== level.id && LEVELS[saved.level]) enter(saved.level);
    player.body.setTranslation(saved.pos, true);
    player.yaw = saved.yaw;
    player.pitch = saved.pitch;
  });
}

start().catch(error => {
  console.error(error);
  const loading = document.getElementById("loading");
  loading.hidden = false;
  loading.textContent = `Couldn't start: ${error.message}`;
});
