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
//  - Fusing never comes undone. Prune (Q, once earned) is the only cut, and it leaves a scar.
//  - Every fuse and every cut costs 1 resin. With an empty tank the fork can still seat a tine,
//    but it can't fuse. Reaching zero is allowed: that soft-lock is a design choice, not a bug.
//
// No DOM and no three.js: the game reads `prompt`, `status` and the messages tap() returns.

import { add, sub, scale, length, qrotate, qeuler, qalong } from "./math.js";

export const REACH = 3.2;
const KEY = "[Click / E]";
const SAMPLE_LIFE = 20;        // seconds a carried sample lasts on the tine (Spark: sampleLife)
const GROW_TIME = 1.4;         // seconds a loose piece takes to grow into what it is grafted to
const GROWTH_REACH = 9;        // how far a seated vine lets the second tine find an anchor
const LIVING = "living";
const ANCHOR = "anchor";

const labelOf = entity => entity.piece.name ?? entity.piece.id;
const tagsOf = entity => entity.piece.tags ?? [];
const graftable = entity => !!entity && !!entity.body && !entity.hidden && !tagsOf(entity).includes("invisible") && !tagsOf(entity).includes("nograft");

export class GraftingFork {
  constructor(world, player, run) {
    this.world = world;
    this.player = player;
    this.run = run;
    this.seated = null;      // { entity, local } first tine, held at a point on that entity's body
    this.events = [];        // { type: "fused" | "seated" | "lifted", ... } drained by the view
    this.growing = [];       // loose pieces growing into what they were grafted to
  }

  // Per physics step: carried samples fade, grafted loose pieces grow into place. Returns a message, if any.
  tick(dt) {
    let msg = null;
    if (this.seated) {
      this.seated.age = (this.seated.age ?? 0) + dt;
      if (this.seated.age > SAMPLE_LIFE) {
        this.seated = null;
        this.events.push({ type: "lifted" });
        msg = "The sample fades from the tine.";
      }
    }
    for (const g of [...this.growing]) {
      g.t = Math.min(1, g.t + dt / GROW_TIME);
      const remaining = Math.max(dt, (1 - g.t) * GROW_TIME);
      const ownerPoint = this.worldPoint({ entity: g.owner, local: g.ownerLocal });
      const otherPoint = this.worldPoint({ entity: g.other, local: g.otherLocal });
      const k = Math.min(1, dt / remaining);
      const p = g.owner.body.translation();
      g.owner.body.setNextKinematicTranslation({ x: p.x + (otherPoint.x - ownerPoint.x) * k, y: p.y + (otherPoint.y - ownerPoint.y) * k, z: p.z + (otherPoint.z - ownerPoint.z) * k });
      if (g.t >= 1) {
        this.growing.splice(this.growing.indexOf(g), 1);
        const { Dynamic } = this.world.RAPIER.RigidBodyType;
        g.owner.body.setBodyType(Dynamic, true);
        if (g.heldOther) g.other.body.setBodyType(Dynamic, true);
        this.world.fuse(g.owner, g.other, otherPoint);
        this.events.push({ type: "fused", a: g.owner, b: g.other, points: [otherPoint] });
      }
    }
    return msg;
  }

  // Spark's pairing rules: why a second tap would fail, or null if it can take.
  pairRefusal(first, target) {
    if (target.body === first.body) return "The second tine needs a different material";
    const living = e => tagsOf(e).includes(LIVING);
    const loose = e => (e.piece.body ?? "static") === "dynamic" && !this.world.isFixed(e);
    if (!first.piece.swing && !first.piece.settle && !living(first) && !living(target) && !loose(first) && !loose(target)) {
      return `${labelOf(first)} and ${labelOf(target).toLowerCase()}: two fixed structures. Nothing living or loose to carry the graft.`;
    }
    return null;
  }

  get status() {
    const verbs = this.run?.knows.prune ? "Graft · Prune" : "Graft";
    return this.seated ? `Sample: ${labelOf(this.seated.entity)}` : `${verbs} ready`;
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
    let entity = this.world.entityForCollider(hit.collider);
    if (entity.piece.spanOf) entity = this.world.entities.get(entity.piece.spanOf) ?? entity;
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
    if (!target) return "";
    const name = labelOf(target.entity);
    const prune = this.run?.knows.prune && this.prunable(target.entity) ? "   Q · Prune" : "";
    if (!this.seated) return `${KEY}  Tap tine: take a sample of the ${name.toLowerCase()}${prune}`;
    if (target.entity.body === this.seated.entity.body) return "The second tine needs a different material";
    const why = this.pairRefusal(this.seated.entity, target.entity);
    if (why) return why;
    return `${KEY}  Tap second tine: graft ${labelOf(this.seated.entity).toLowerCase()} to ${name.toLowerCase()}${prune}`;
  }

  prunable(entity) {
    const tags = tagsOf(entity);
    if (tags.includes("prunable")) return true;
    if (entity.piece.swing && entity.graftedTo && entity.body.isFixed()) return true;
    const loose = (entity.piece.body ?? "static") === "dynamic";
    return loose && (entity.body.isFixed() || this.world.assemblyOf(entity).length > 1);
  }

  // District rules on grafting. Firstbloom fuses only at brass-stamped civic anchors.
  ruleRefuses(first, target) {
    const rules = this.world.level.rules ?? {};
    if (rules.permit === "stamped" && !tagsOf(target).includes("stamped") && !tagsOf(first).includes("stamped")) {
      return "Unpermitted graft. Firstbloom fuses only at stamped civic anchors.";
    }
    return null;
  }

  // Thornwood: a cut on anything registered with the Briar Court needs a writ. A writ covers the cut.
  needsWrit(entity) {
    return this.world.level.rules?.writs && tagsOf(entity).includes("registered");
  }

  // Q: cut at the aim point. Needs Prune and 1 resin (or, in Thornwood, a writ for registered growth).
  prune() {
    const target = this.aim();
    // Spark's calibrate cut: the first strangler teaches the shears.
    if (!this.run?.knows.prune && target?.entity.piece.teaches === "prune") { this.run.knows.prune = true; this.events.push({ type: "learned", verb: "prune" }); }
    if (!this.run?.knows.prune) return null;
    if (!target) return "The shears close on nothing.";
    if (!this.prunable(target.entity)) return `Nothing on the ${labelOf(target.entity).toLowerCase()} to cut.`;
    const writ = this.needsWrit(target.entity);
    if (writ && !this.run.writs) return "The Briar Court requires a writ for that cut. The Writ Desk sells them.";
    if (!writ && !this.run.canAfford("prune")) return "The fork is dry. A cut needs resin.";
    if (this.seated && this.world.assemblyOf(target.entity).includes(this.seated.entity)) this.seated = null;
    const result = this.world.sever(target.entity, target.point);
    if (!result.ok) return `Nothing on the ${labelOf(target.entity).toLowerCase()} to cut.`;
    if (writ) this.run.writs -= 1;
    else this.run.spend("prune");
    if (target.entity.piece.storyFlag) { this.run.flags[target.entity.piece.storyFlag] = true; this.run.noteFlag?.(target.entity.piece.storyFlag); }
    this.events.push({ type: "pruned", entity: target.entity, points: result.cuts, kind: result.kind });
    if (result.kind === "span") return "The shears bite through. Both halves recoil and swing back to their posts. The scar stays.";
    if (result.kind === "growth") return "You cut the growth away. It withers. The scar stays.";
    return `You cut the ${labelOf(target.entity).toLowerCase()} free. Where it was fused, a scar knot stays.`;
  }

  lift() {
    if (!this.seated) return null;
    this.seated = null;
    this.events.push({ type: "lifted" });
    return "You lift the tine. Nothing was fused, nothing spent.";
  }

  tap() {
    const target = this.aim();
    if (!target) return this.seated ? "The second tine finds nothing to take hold of." : "Nothing in reach to graft.";
    const { entity, point } = target;

    if (!this.seated) {
      this.seated = { entity, local: this.localPoint(entity, point) };
      this.events.push({ type: "seated", entity, point });
      const hint = entity.piece.nextHint ? ` - ${entity.piece.nextHint}` : (tagsOf(entity).includes(LIVING) && entity.piece.swing ? " - it wants an anchor" : "");
      return `Sample taken: ${labelOf(entity).toLowerCase()}${hint}`;
    }

    const first = this.seated.entity;
    if (entity.body === first.body) return this.lift();
    if (!this.run.canAfford("graft")) return "The fork is dry. It needs resin to fuse.";

    const refusedByRule = this.ruleRefuses(first, entity);
    if (refusedByRule) return refusedByRule;
    if (first.piece.swing) return this.graftSpan(first, entity);
    if (first.piece.settle) return this.graftSettle(first, entity);

    const why = this.pairRefusal(first, entity);
    if (why) return why;
    const firstPoint = this.worldPoint(this.seated);
    const a = labelOf(first).toLowerCase(), b = labelOf(entity).toLowerCase();
    const loose = e => (e.piece.body ?? "static") === "dynamic" && !this.world.isFixed(e);
    // Living growth on fixed structure: a strand grows between them (Spark's cosmetic graft).
    if (this.world.isFixed(first) && this.world.isFixed(entity)) {
      this.run.spend("graft");
      this.seated = null;
      this.events.push({ type: "strand", a: first, b: entity, points: [firstPoint, point] });
      return `Grafted ${a} to ${b}`;
    }
    // Two loose pieces: a free one grows into the other over a moment, then they are one piece.
    const free = e => loose(e) && this.world.assemblyOf(e).length === 1;
    if (loose(first) && loose(entity) && (free(first) || free(entity)) && first.body !== entity.body) {
      const owner = free(first) ? first : entity, other = owner === first ? entity : first;
      const ownerLocal = owner === first ? this.seated.local : this.localPoint(entity, point);
      const otherLocal = owner === first ? this.localPoint(entity, point) : this.seated.local;
      const { KinematicPositionBased } = this.world.RAPIER.RigidBodyType;
      owner.body.setBodyType(KinematicPositionBased, true);
      const heldOther = !this.world.isFixed(other);
      if (heldOther) other.body.setBodyType(KinematicPositionBased, true);
      this.growing.push({ owner, other, ownerLocal, otherLocal, heldOther, t: 0 });
      this.run.spend("graft");
      this.seated = null;
      this.events.push({ type: "growing", a: owner, b: other, points: [firstPoint, point] });
      return `Grafted ${a} to ${b} - they fuse into one piece`;
    }
    const result = this.world.fuse(first, entity, midpoint(firstPoint, point));
    if (!result.ok) return this.refusal(result.reason, entity);
    this.run.spend("graft");
    this.seated = null;
    this.events.push({ type: "fused", a: first, b: entity, points: [firstPoint, point] });
    return `Grafted ${a} to ${b} - it fuses fast`;
  }

  // A hanging span swings from its root; grafting it onto an anchor lays it out to that anchor and holds it.
  graftSpan(span, target) {
    if (span.piece.swing.chain) return this.graftChain(span, target);
    const what = labelOf(span).toLowerCase();
    if (!tagsOf(target).includes(ANCHOR)) return `The ${what} won't take there. It needs an anchor: a post or deck across the gap.`;
    const swing = span.piece.swing; // { root: [x,y,z], rootAnchor, length, thickness, axis }
    if (target.piece.id === swing.rootAnchor) return `The ${what} already hangs from that anchor. It needs another.`;
    const root = { x: swing.root[0], y: swing.root[1], z: swing.root[2] };
    const landing = this.anchorLanding(target);
    const along = sub(landing, root);
    const reach = length(along);
    if (reach > swing.length + 0.2) return `The ${what} can't stretch that far.`;

    // Lay the span from its root toward the anchor, top face on that line.
    const from = this.world.worldPose(span);
    const dir = scale(along, 1 / reach);
    const q = qalong(dir, swing.axis);
    const centre = add(add(root, scale(dir, swing.length / 2)), qrotate(q, { x: 0, y: -swing.thickness / 2, z: 0 }));
    this.world.place(span, { t: centre, q });
    const result = this.world.fuse(span, target, landing);
    if (!result.ok) return this.refusal(result.reason, target);
    this.run.spend("graft");
    span.graftedTo = target.piece.id;
    span.graftLanding = landing;
    if (span.piece.storyFlag) { this.run.flags[span.piece.storyFlag] = true; this.run.noteFlag?.(span.piece.storyFlag); }
    this.seated = null;
    this.events.push({ type: "fused", a: span, b: target, points: [root, landing], pull: { from, to: this.world.worldPose(span) } });
    return `Graft takes - the ${what} knits to the ${labelOf(target).toLowerCase()} and pulls taut`;
  }

  // Spark's GraftSpan: a chain of slats hanging from its root. Knit it to an anchor across the gap
  // and it draws up taut, root first, into a walkable span (the view animates the slats).
  graftChain(span, target) {
    const what = labelOf(span).toLowerCase();
    if (!tagsOf(target).includes(ANCHOR)) return `The ${what} won't take there. Knit it to the walkway, the timber post or the living vine.`;
    const swing = span.piece.swing;
    if (swing.anchors && !swing.anchors.includes(target.piece.id)) return `The ${what} won't take there. ${span.piece.nextHint ? span.piece.nextHint[0].toUpperCase() + span.piece.nextHint.slice(1) + "." : ""}`.trim();
    const root = { x: swing.root[0], y: swing.root[1], z: swing.root[2] };
    // Spark's GraftSpan pulls taut along its own line; the anchor only knits the root.
    const landing = swing.end ? { x: swing.end[0], y: swing.end[1], z: swing.end[2] } : this.anchorLanding(target);
    const along = sub(landing, root);
    const reach = length(along);
    if (reach > swing.length + 0.3) return `The ${what} can't stretch that far.`;
    this.run.spend("graft");
    const yaw = Math.atan2(along.x, along.z), pitch = -Math.asin(along.y / reach);
    for (const [id, e] of this.world.entities) if (e.piece.spanOf === span.piece.id) this.world.removePiece(id);
    this.world.removePiece(span.piece.id);
    const deck = this.world.addPiece({ id: `${span.piece.id}-knit`, name: span.piece.name, shape: "box",
      // Spark pivots sit just under the deck line; lift the knit deck so its top meets the walkways
      // instead of leaving a lip at each end.
      pos: [root.x + along.x / 2, root.y + along.y / 2 + 0.04, root.z + along.z / 2], size: [1.5, 0.16, reach + 0.4],
      rot: [pitch, yaw, 0], tags: ["deck", "invisible-mesh", "nograft"] });
    span.graftedTo = target.piece.id;
    if (span.piece.storyFlag) { this.run.flags[span.piece.storyFlag] = true; this.run.noteFlag?.(span.piece.storyFlag); }
    this.seated = null;
    this.events.push({ type: "fused", a: span, b: target, points: [landing], pull: { chain: swing.chain } });
    this.world.events.push({ type: "added", entity: deck });
    return `Graft takes - the ${what} knits to the ${labelOf(target).toLowerCase()} and pulls taut`;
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
    this.run.spend("graft");
    piece.graftedTo = target.piece.id;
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
