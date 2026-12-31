// Browser entry point: loads physics, builds the opening, runs the game loop.
import RAPIER from "rapier";
import { GameWorld } from "./world.js";
import { Player } from "./player.js";
import { View } from "./view.js";
import { Input } from "./input.js";
import { Hud } from "./hud.js";
import { GraftingFork } from "./fork.js";
import { Run } from "./run.js";
import { interact, interactPrompt } from "./interact.js";
import { opening } from "./levels/opening.js";

const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

async function start() {
  await RAPIER.init();
  const canvas = document.getElementById("game");
  const world = new GameWorld(RAPIER, opening);
  const player = new Player(world, opening.spawn);
  const fork = new GraftingFork(world, player);
  const run = new Run(world);
  const view = new View(canvas, world);
  const input = new Input(canvas);
  const hud = new Hud();
  hud.setObjective(opening.objective, opening.objectiveDetail);

  const startScreen = document.getElementById("start-screen");
  const pauseHint = document.getElementById("pause-hint");
  let running = false;

  const begin = () => {
    startScreen.hidden = true;
    running = true;
    input.lock();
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
        if (sample.lift) { const msg = fork.lift(); if (msg) hud.toast(msg); }
        if (sample.use) hud.toast(interact(world, player, fork, run));
        world.step(STEP);
        acc -= STEP;
        steps += 1;
      }
      if (steps === MAX_STEPS_PER_FRAME) acc = 0;
      for (const event of player.events.splice(0)) {
        if (event.type === "fell") hud.toast("You come to on firmer footing.");
      }
      view.handleForkEvents(fork.events.splice(0));
      const runEvents = run.events.splice(0);
      if (runEvents.some(e => e.type === "objective-done")) hud.setObjective(opening.objectiveDone, opening.objectiveDoneDetail);
      view.handleRunEvents(runEvents);
      hud.setPrompt(interactPrompt(world, player, fork, run));
      hud.setForkStatus(fork.status, run.resinText);
      hud.update(dt);
    }
    view.render(player, fork);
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
