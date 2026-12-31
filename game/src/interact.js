// One E key for everything: use the thing under the reticle if it's usable (a bloom, a sluice),
// otherwise hand the tap to the grafting fork.
import { add, scale } from "./math.js";
import { REACH } from "./fork.js";

export function lookTarget(world, player, reach = REACH) {
  const { RAPIER, physics } = world;
  const origin = player.eye;
  const dir = player.lookDirection;
  const hit = physics.castRay(new RAPIER.Ray(origin, dir), reach, true, undefined, undefined, player.collider, undefined,
    collider => {
      const e = world.entityForCollider(collider);
      return !!e && !e.hidden && !(e.piece.tags ?? []).includes("invisible");
    });
  if (!hit) return null;
  return { entity: world.entityForCollider(hit.collider), point: add(origin, scale(dir, hit.timeOfImpact)) };
}

export function interactPrompt(world, player, fork, run) {
  const target = lookTarget(world, player);
  if (target && run.usable(target.entity)) return run.prompt(target.entity);
  if (target && (target.entity.piece.tags ?? []).includes("nograft")) return "";
  return fork.prompt();
}

export function interact(world, player, fork, run) {
  const target = lookTarget(world, player);
  if (target && run.usable(target.entity)) return run.use(target.entity);
  if (target && (target.entity.piece.tags ?? []).includes("nograft")) return "The fork won't take on that.";
  return fork.tap();
}

// F: store a pod (later, Drain a plant).
export function store(world, player, run) {
  const target = lookTarget(world, player);
  return target ? run.store(target.entity) : null;
}
