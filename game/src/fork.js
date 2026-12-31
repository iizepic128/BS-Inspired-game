// The grafting fork. Graft only, for now: seat the first tine on one thing, touch the second
// tine to another, and the two are fused for good. "Once fused, things are fused."
//
// Rules carried over from the Spark build:
//  - Every tap answers, even when nothing happens.
//  - The aim ignores things that can't be grafted (invisible blockers, visual-only pieces).
//  - Living growth (a hanging vine span) takes only on an anchor. When it takes, it pulls taut
//    from where it grows to that anchor and holds. Its far anchor can be touched from farther
//    away than normal, along the line of growth.
//  - Fusing never comes undone here. Prune, later, is the only cut.
//
// No DOM and no three.js: the game reads `prompt`, `status` and the messages tap() returns.

import { add, sub, scale, length, qaxis, qmul, qrotate } from "./math.js";

export const REACH = 3.2;
const GROWTH_REACH = 9;        // how far a seated vine lets the second tine find an anchor
const LIVING = "living";
const ANCHOR = "anchor";

const labelOf = entity => entity.piece.name ?? entity.piece.id;
const tagsOf = entity => entity.piece.tags ?? [];
const graftable = entity => !!entity && !!entity.body && !tagsOf(entity).includes("invisible") && !tagsOf(entity).includes("nograft");

export class GraftingFork {
  constructor(world, player) {
    this.world = world;
    this.player = player;
    this.seated = null;      // { entity, local } first tine, held at a point on that entity's body
    this.events = [];        // { type: "fused" | "seated" | "lifted", ... } drained by the view
  }

  get status() {
    return this.seated ? `Tine seated: ${labelOf(this.seated.entity)}` : "Graft ready";
  }

  // What the reticle is on, within reach. Returns { entity, point, distance } or null.
  aim() {
    const { RAPIER, physics } = this.world;
    const origin = this.player.eye;
    const dir = this.player.lookDirection;
    const ray = new RAPIER.Ray(origin, dir);
    const far = this.seatedOnLiving() ? GROWTH_REACH : REACH;
    const hit = physics.castRay(ray, far, true, undefined, undefined, this.player.collider, undefined,
      collider => graftable(this.world.entityForCollider(collider)));
    if (!hit) return null;
    const entity = this.world.entityForCollider(hit.collider);
    const point = add(origin, scale(dir, hit.timeOfImpact));
    // Beyond normal reach, only an anchor for the seated vine counts.
    if (hit.timeOfImpact > REACH && !tagsOf(entity).includes(ANCHOR)) return null;
    return { entity, point, distance: hit.timeOfImpact };
  }

  seatedOnLiving() {
    return !!this.seated && tagsOf(this.seated.entity).includes(LIVING);
  }

  // The line under the reticle, for the HUD.
  prompt(target = this.aim()) {
    if (!target) return this.seated ? "Q · Lift the tine" : "";
    const name = labelOf(target.entity);
    if (!this.seated) return `E · Seat the tine: ${name}`;
    if (target.entity.body === this.seated.entity.body) return `${name} · tine seated here`;
    return `E · Fuse to ${name}`;
  }

  lift() {
    if (!this.seated) return null;
    this.seated = null;
    this.events.push({ type: "lifted" });
    return "You lift the tine. Nothing was fused.";
  }

  tap() {
    const target = this.aim();
    if (!target) return this.seated ? "The second tine finds nothing to take hold of." : "Nothing in reach to graft.";
    const { entity, point } = target;

    if (!this.seated) {
      this.seated = { entity, local: this.localPoint(entity, point) };
      this.events.push({ type: "seated", entity, point });
      return tagsOf(entity).includes(LIVING)
        ? `The tine sinks into the ${labelOf(entity).toLowerCase()}. It wants an anchor.`
        : `First tine seated on the ${labelOf(entity).toLowerCase()}.`;
    }

    const first = this.seated.entity;
    if (entity.body === first.body) return "The tine is already seated there.";

    if (tagsOf(first).includes(LIVING)) return this.graftGrowth(first, entity, point);

    const firstPoint = this.worldPoint(this.seated);
    const result = this.world.fuse(first, entity, midpoint(firstPoint, point));
    if (!result.ok) return this.refusal(result.reason, entity);
    this.seated = null;
    this.events.push({ type: "fused", a: first, b: entity, points: [firstPoint, point] });
    return this.world.isFixed(entity) || this.world.isFixed(first)
      ? `The ${labelOf(first).toLowerCase()} and the ${labelOf(entity).toLowerCase()} fuse. It won't move again.`
      : `The ${labelOf(first).toLowerCase()} and the ${labelOf(entity).toLowerCase()} fuse into one.`;
  }

  // A living span grows from its hinge; grafting it onto an anchor pulls it taut and holds it there.
  graftGrowth(vine, target, point) {
    if (!tagsOf(target).includes(ANCHOR)) return "The vine won't take there. It needs an anchor.";
    const growth = vine.piece.growth; // { root: [x,y,z], rootAnchor, length, thickness }
    if (target.piece.id === growth.rootAnchor) return "The vine already grows from that anchor. It needs another.";
    const root = { x: growth.root[0], y: growth.root[1], z: growth.root[2] };
    const anchorTop = this.anchorLanding(target, point);
    const span = sub(anchorTop, root);
    const reach = length(span);
    if (reach > growth.length + 0.2) return "The vine can't stretch that far.";

    // Lay the span from its root toward the anchor, top face along that line.
    const dir = scale(span, 1 / reach);
    const yaw = Math.atan2(-dir.z, dir.x);
    const pitch = Math.asin(dir.y);
    const q = qmul(qaxis({ x: 0, y: 1, z: 0 }, yaw), qaxis({ x: 0, y: 0, z: 1 }, pitch));
    const halfThick = growth.thickness / 2;
    const centre = add(add(root, scale(dir, growth.length / 2)), qrotate(q, { x: 0, y: -halfThick, z: 0 }));
    this.world.place(vine, { t: centre, q });
    const result = this.world.fuse(vine, target, anchorTop);
    if (!result.ok) return this.refusal(result.reason, target);
    this.seated = null;
    this.events.push({ type: "fused", a: vine, b: target, points: [root, anchorTop] });
    return "The vine pulls taut across the gap and fuses to the anchor. It holds.";
  }

  // Where a vine grafted to this anchor lands: the anchor's foot, at deck height.
  anchorLanding(anchor, point) {
    const landing = anchor.piece.landing;
    return landing ? { x: landing[0], y: landing[1], z: landing[2] } : point;
  }

  refusal(reason, entity) {
    if (reason === "already-fused") return "Those are already one thing.";
    if (reason === "both-fixed") return `The ${labelOf(entity).toLowerCase()} is already held fast. Neither end would move.`;
    return "The fork finds nothing to fuse.";
  }

  localPoint(entity, point) {
    const t = entity.body.translation();
    const q = entity.body.rotation();
    return qrotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, sub(point, t));
  }

  worldPoint({ entity, local }) {
    return add(entity.body.translation(), qrotate(entity.body.rotation(), local));
  }
}

function midpoint(a, b) {
  return scale(add(a, b), 0.5);
}
