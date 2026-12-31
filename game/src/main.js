// Browser entry point: loads physics, builds the opening, runs the game loop.
import RAPIER from "rapier";
import { GameWorld } from "./world.js";
import { Player } from "./player.js";
import { View } from "./view.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { GraftingFork } from "./fork.js";
import { Run } from "./run.js";
import { interact, interactPrompt, store } from "./interact.js";
import { FALL_DAMAGE } from "./run.js";
import { Sound } from "./audio.js";
import { playIntro } from "./intro.js";
import { opening } from "./levels/opening.js";

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

async function start() {
  await RAPIER.init();
  const canvas = document.getElementById("game");
  const world = new GameWorld(RAPIER, opening);
  const player = new Player(world, opening.spawn);
  const run = new Run(world);
  const fork = new GraftingFork(world, player, run);
  const sound = new Sound();
  const view = new View(canvas, world, sound);
  const input = new Input(canvas);
  const hud = new Hud();
  hud.setObjective(opening.objective, opening.objectiveDetail);

  const startScreen = document.getElementById("start-screen");
  const pauseHint = document.getElementById("pause-hint");
  let running = false;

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

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (running) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
        const sample = input.sample(STEP);
        player.update(STEP, sample);
        if (sample.prune) { const msg = fork.prune(); if (msg) hud.toast(msg); if (msg && !fork.events.some(e => e.type === "pruned")) sound.play("refuse"); }
        if (sample.store) { const msg = store(world, player, run); if (msg) hud.toast(msg); }
        if (sample.use) {
          hud.toast(interact(world, player, fork, run));
          sound.play(fork.events.length || run.events.length ? "tap" : "refuse");
        }
        world.step(STEP);
        acc -= STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS_PER_FRAME) acc = 0;
      for (const event of player.events.splice(0)) {
        if (event.type !== "fell") continue;
        const outcome = run.hurt(FALL_DAMAGE, "fall");
        if (outcome !== "blackout") hud.toast("You catch yourself on firmer footing. Something tore.");
      }
      const forkEvents = fork.events.splice(0);
      for (const e of forkEvents) sound.play({ fused: "graft", seated: "seat", pruned: "cut" }[e.type]);
      view.handleForkEvents(forkEvents);
      const runEvents = run.events.splice(0);
      for (const e of runEvents) sound.play({ harvest: "harvest", drain: "seal", hurt: "hurt", learned: "seat" }[e.type]);
      if (runEvents.some(e => e.type === "objective-done")) hud.setObjective(opening.objectiveDone, opening.objectiveDoneDetail);
      const blackout = runEvents.find(e => e.type === "blackout");
      if (blackout) {
        hud.blackout();
        hud.toast(blackout.spilled ? `You black out. You come to on firm footing; ${blackout.spilled} resin spilled.` : "You black out. You come to on firm footing.", 5);
      }
      view.handleWorldEvents(world.events.splice(0));
      view.handleRunEvents(runEvents);
      hud.setPrompt(interactPrompt(world, player, fork, run));
      hud.setForkStatus(fork.status, run.resinText);
      hud.setVitality(run.health, run.condition);
      hud.update(dt);
    }
    view.render(player, fork, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // When this page is hosted as a Claude artifact, a new version reloads it: put Mara back where she was.
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ pos: player.position, yaw: player.yaw, pitch: player.pitch, started: running }));
  hot?.ready?.(saved => {
    if (!saved?.pos) return;
    player.body.setTranslation(saved.pos, true);
    player.yaw = saved.yaw;
    player.pitch = saved.pitch;
  });
  window.calyx = { world, player, view, fork, run }; // handy for poking at things from the browser console
}

start().catch(error => {
  console.error(error);
  const loading = document.getElementById("loading");
  loading.hidden = false;
  loading.textContent = `Couldn't start: ${error.message}`;
});
