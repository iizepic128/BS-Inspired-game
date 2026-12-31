// The grafting fork. Graft only, for now: seat the first tine on one thing, touch the second
// tine to another, and the two are fused for good. "Once fused, things are fused."
//
// Rules carried over from the Spark build:
//  - Every tap answers, even when nothing happens.
//  - The aim ignores things that can't be grafted (invisible blockers, visual-only pieces).
//  - A hanging span (the vine, the bridge plank) takes only on an anchor. When it takes, it swings
//    out from where it hangs to that anchor and holds. Its far anchor can be touched from farther
//    away than normal, along the line of the span.
//  - A hanging piece with a settle place (the broken lift) takes only on what it belongs to, and
//    locks into that place. Neither can be fused anywhere else, so the climb can't be broken by
//    an accidental graft.
//  - Fusing never comes undone here. Prune, later, is the only cut.
//
// No DOM and no three.js: the game reads `prompt`, `status` and the messages tap() returns.

import { add, sub, scale, length, qrotate, qeuler, qalong } from "./math.js";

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
    const far = this.seatedOnSpan() ? GROWTH_REACH : REACH;
    const hit = physics.castRay(ray, far, true, undefined, undefined, this.player.collider, undefined,
      collider => graftable(this.world.entityForCollider(collider)));
    if (!hit) return null;
    const entity = this.world.entityForCollider(hit.collider);
    const point = add(origin, scale(dir, hit.timeOfImpact));
    // Beyond normal reach, only an anchor for the seated vine counts.
    if (hit.timeOfImpact > REACH && !tagsOf(entity).includes(ANCHOR)) return null;
    return { entity, point, distance: hit.timeOfImpact };
  }

  seatedOnSpan() {
    return !!this.seated && !!this.seated.entity.piece.swing;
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
      if (tagsOf(entity).includes(LIVING)) return `The tine sinks into the ${labelOf(entity).toLowerCase()}. It wants an anchor.`;
      return `First tine seated on the ${labelOf(entity).toLowerCase()}.`;
    }

    const first = this.seated.entity;
    if (entity.body === first.body) return "The tine is already seated there.";

    if (first.piece.swing) return this.graftSpan(first, entity);
    if (first.piece.settle) return this.graftSettle(first, entity);

    const firstPoint = this.worldPoint(this.seated);
    const result = this.world.fuse(first, entity, midpoint(firstPoint, point));
    if (!result.ok) return this.refusal(result.reason, entity);
    this.seated = null;
    this.events.push({ type: "fused", a: first, b: entity, points: [firstPoint, point] });
    return this.world.isFixed(entity) || this.world.isFixed(first)
      ? `The ${labelOf(first).toLowerCase()} and the ${labelOf(entity).toLowerCase()} fuse. It won't move again.`
      : `The ${labelOf(first).toLowerCase()} and the ${labelOf(entity).toLowerCase()} fuse into one.`;
  }

  // A hanging span swings from its root; grafting it onto an anchor lays it out to that anchor and holds it.
  graftSpan(span, target) {
    const what = labelOf(span).toLowerCase();
    if (!tagsOf(target).includes(ANCHOR)) return `The ${what} won't take there. It needs an anchor.`;
    const swing = span.piece.swing; // { root: [x,y,z], rootAnchor, length, thickness, axis }
    if (target.piece.id === swing.rootAnchor) return `The ${what} already hangs from that anchor. It needs another.`;
    const root = { x: swing.root[0], y: swing.root[1], z: swing.root[2] };
    const landing = this.anchorLanding(target);
    const along = sub(landing, root);
    const reach = length(along);
    if (reach > swing.length + 0.2) return `The ${what} can't stretch that far.`;

    // Lay the span from its root toward the anchor, top face on that line.
    const dir = scale(along, 1 / reach);
    const q = qalong(dir, swing.axis);
    const centre = add(add(root, scale(dir, swing.length / 2)), qrotate(q, { x: 0, y: -swing.thickness / 2, z: 0 }));
    this.world.place(span, { t: centre, q });
    const result = this.world.fuse(span, target, landing);
    if (!result.ok) return this.refusal(result.reason, target);
    this.seated = null;
    this.events.push({ type: "fused", a: span, b: target, points: [root, landing] });
    return tagsOf(span).includes(LIVING)
      ? "The vine pulls taut across the gap and fuses to the anchor. It holds."
      : `The ${what} swings out and fuses to the ${labelOf(target).toLowerCase()}. It holds.`;
  }

  // A hanging piece that belongs somewhere locks into place when grafted to what holds it.
  graftSettle(piece, target) {
    const settle = piece.piece.settle; // { onto: [ids], pos, rot }
    const what = labelOf(piece).toLowerCase();
    if (!settle.onto.includes(target.piece.id)) return `The ${what} won't take there. It belongs on its rails.`;
    const pos = { x: settle.pos[0], y: settle.pos[1], z: settle.pos[2] };
    this.world.place(piece, { t: pos, q: qeuler(settle.rot) });
    const result = this.world.fuse(piece, target, pos);
    if (!result.ok) return this.refusal(result.reason, target);
    this.seated = null;
    this.events.push({ type: "fused", a: piece, b: target, points: [this.nearestOn(target, pos)] });
    return `The ${what} swings up and fuses to the ${labelOf(target).toLowerCase()}. It holds level.`;
  }

  nearestOn(target, point) {
    const t = target.body.translation();
    return { x: t.x, y: point.y, z: t.z };
  }

  // Where a span grafted to this anchor lands: the anchor's foot, at deck height.
  anchorLanding(anchor) {
    const landing = anchor.piece.landing ?? [anchor.body.translation().x, anchor.body.translation().y, anchor.body.translation().z];
    return { x: landing[0], y: landing[1], z: landing[2] };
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
