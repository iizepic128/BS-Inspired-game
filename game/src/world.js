// Builds the physics side of a level from its plain-data pieces (see levels/opening.js),
// and owns the rules for fusing them. No three.js and no DOM here, so this file runs the
// same in the browser and in tests.
//
// Each piece becomes an entity: { piece, body, collider, local }. `local` is the piece's pose
// relative to its body. It starts as identity; when two loose things are fused, the second
// one's collider moves onto the first one's body, so they become a single rigid body.

import { IDENTITY, ZERO, add, sub, scale, qeuler, qrotate, compose, relative } from "./math.js";

export const GRAVITY = -9.81;

export function colliderDesc(RAPIER, piece) {
  if (piece.shape === "sphere") return RAPIER.ColliderDesc.ball(Math.max(...piece.size) / 2);
  if (piece.shape === "capsule") return RAPIER.ColliderDesc.cuboid(piece.size[0] / 2, piece.size[1] / 2, piece.size[2] / 2);
  if (piece.shape === "quad") return RAPIER.ColliderDesc.cuboid(piece.size[0] / 2, piece.size[1] / 2, 0.01);
  if (piece.shape === "cylinder") {
    const [radius, height] = piece.size;
    return RAPIER.ColliderDesc.cylinder(height / 2, radius);
  }
  const [w, h, d] = piece.size;
  return RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
}

function density(piece) {
  if (!piece.mass) return 1;
  const [w, h, d] = piece.shape === "cylinder" ? [piece.size[0] * 2, piece.size[1], piece.size[0] * 2] : piece.size;
  return piece.mass / (w * h * d);
}

const length3 = v => Math.hypot(v.x, v.y, v.z);

export const bodyPose = body => ({ t: body.translation(), q: body.rotation() });

export class GameWorld {
  constructor(RAPIER, level) {
    this.RAPIER = RAPIER;
    this.level = level;
    this.physics = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.entities = new Map();  // piece id -> entity
    this.byCollider = new Map(); // collider handle -> entity
    this.fusions = [];           // { a, b, point } in the order they were made; Prune will read these
    this.joints = new Map();     // piece id -> hinge joint holding it (hanging growth)
    this.hinges = new Map();     // piece id -> hinge spec it hangs from, so a cut half can hang again
    this.events = [];            // { type: "added", entity } for pieces made during play (cut halves)

    for (const piece of level.pieces) this.addPiece(piece);
    for (const hinge of level.hinges ?? []) this.addHinge(hinge);
    // One step so scene queries (rays, character movement) see every collider.
    this.physics.step();
  }

  addPiece(piece) {
    const { RAPIER } = this;
    const kind = piece.body ?? "static";
    const entity = { piece, body: null, collider: null, local: { t: ZERO, q: IDENTITY } };
    if (kind !== "none") {
      const bodyDesc = kind === "dynamic" ? RAPIER.RigidBodyDesc.dynamic()
        : kind === "kinematic" ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.fixed();
      bodyDesc.setTranslation(...piece.pos).setRotation(qeuler(piece.rot));
      if (kind === "dynamic") bodyDesc.setLinearDamping(0.05).setAngularDamping(0.2).setCcdEnabled(true);
      entity.body = this.physics.createRigidBody(bodyDesc);
      this.attachCollider(entity, entity.body, entity.local);
    }
    if (piece.hidden && entity.collider) entity.collider.setEnabled(false);
    entity.hidden = !!piece.hidden;
    this.entities.set(piece.id, entity);
    return entity;
  }

  // Trace shows what was hidden: ghost strands, cut points, the anchors a ghost span can take.
  reveal(id) {
    const entity = this.entities.get(id);
    if (!entity || !entity.hidden) return false;
    entity.hidden = false;
    entity.collider?.setEnabled(true);
    this.events.push({ type: "revealed", entity });
    return true;
  }

  attachCollider(entity, body, local) {
    const desc = colliderDesc(this.RAPIER, entity.piece)
      .setFriction(entity.piece.friction ?? 0.8)
      .setDensity(density(entity.piece))
      .setTranslation(local.t.x, local.t.y, local.t.z)
      .setRotation(local.q);
    entity.body = body;
    entity.local = local;
    entity.collider = this.physics.createCollider(desc, body);
    this.byCollider.set(entity.collider.handle, entity);
  }

  // Hanging growth: a loose piece swinging from a point on a fixed piece.
  addHinge({ piece, parent, at, axis }) {
    this.hinges.set(piece, { piece, parent, at, axis });
    const child = this.entities.get(piece);
    const host = this.entities.get(parent);
    const hostPose = bodyPose(host.body);
    const childPose = bodyPose(child.body);
    const point = { x: at[0], y: at[1], z: at[2] };
    const a1 = relative(hostPose, { t: point, q: IDENTITY }).t;
    const a2 = relative(childPose, { t: point, q: IDENTITY }).t;
    const data = this.RAPIER.JointData.revolute(a1, a2, { x: axis[0], y: axis[1], z: axis[2] });
    this.joints.set(piece, this.physics.createImpulseJoint(data, host.body, child.body, true));
  }

  entityForCollider(collider) {
    return collider ? this.byCollider.get(collider.handle) ?? null : null;
  }

  // Every entity riding on the same body: the whole fused assembly.
  assemblyOf(entity) {
    return [...this.entities.values()].filter(e => e.body && e.body === entity.body);
  }

  isFixed(entity) {
    return !!entity.body && entity.body.isFixed();
  }

  worldPose(entity) {
    return compose(bodyPose(entity.body), entity.local);
  }

  // Permanently fuses two pieces. Returns { ok, reason } and never undoes anything.
  //  - loose + loose: one becomes part of the other's body; the assembly moves as one thing.
  //  - loose + fixed: the loose assembly is fixed where it is, for good.
  //  - fixed + fixed: refused, there is nothing to join that isn't already held.
  fuse(a, b, point) {
    if (!a.body || !b.body) return { ok: false, reason: "nothing" };
    if (a.body === b.body) return { ok: false, reason: "already-fused" };
    const aFixed = this.isFixed(a), bFixed = this.isFixed(b);
    if (aFixed && bFixed) return { ok: false, reason: "both-fixed" };

    if (aFixed || bFixed) {
      const loose = aFixed ? b : a;
      this.freeze(loose);
    } else {
      this.merge(a, b);
    }
    this.fusions.push({ a: a.piece.id, b: b.piece.id, point });
    return { ok: true };
  }

  // Fixes a loose assembly in place: zero motion, fixed body, any hinge it hung from is no longer needed.
  freeze(entity) {
    const { body } = entity;
    body.setLinvel(ZERO, false);
    body.setAngvel(ZERO, false);
    body.setBodyType(this.RAPIER.RigidBodyType.Fixed, true);
    for (const member of this.assemblyOf(entity)) this.dropHinge(member.piece.id);
  }

  dropHinge(id) {
    const joint = this.joints.get(id);
    if (!joint) return;
    if (this.physics.getImpulseJoint(joint.handle)) this.physics.removeImpulseJoint(joint, true);
    this.joints.delete(id);
  }

  // Moves every collider on b's body onto a's body, keeping where each one is in the world.
  merge(a, b) {
    const target = a.body;
    const source = b.body;
    const targetPose = bodyPose(target);
    const movers = this.assemblyOf(b);
    for (const member of movers) {
      const world = this.worldPose(member);
      this.byCollider.delete(member.collider.handle);
      this.dropHinge(member.piece.id);
      this.attachCollider(member, target, relative(targetPose, world));
    }
    this.physics.removeRigidBody(source); // also removes its old colliders and joints
    target.wakeUp();
  }

  // Prune: cut at a point. Returns { ok, reason, cuts: [points] }. Costs are the caller's business.
  //  - a grafted span splits at the cut; each half recoils and hangs from the post it was fused to
  //  - a piece fused into an assembly (or fixed by a fusion) comes free as its own loose body
  //  - prunable growth (a vine curtain) is cut away
  //  - anything else has nothing to cut
  sever(entity, point) {
    if (!entity?.body) return { ok: false, reason: "nothing" };
    const tags = entity.piece.tags ?? [];
    if (entity.piece.swing && entity.body.isFixed() && entity.graftedTo) return this.splitSpan(entity, point);
    if (tags.includes("prunable")) {
      // Load-bearing growth: whatever it held up comes down.
      for (const id of entity.piece.holds ?? []) {
        const held = this.entities.get(id);
        if (held?.body?.isFixed()) held.body.setBodyType(this.RAPIER.RigidBodyType.Dynamic, true);
        if (held) held.dropped = true;
      }
      this.removePiece(entity.piece.id);
      this.events.push({ type: "withered", entity });
      return { ok: true, cuts: [point], kind: "growth" };
    }
    const assembly = this.assemblyOf(entity);
    const wasLoose = (entity.piece.body ?? "static") === "dynamic";
    if (wasLoose && (assembly.length > 1 || entity.body.isFixed())) {
      this.detach(entity, assembly);
      this.fusions = this.fusions.filter(f => f.a !== entity.piece.id && f.b !== entity.piece.id);
      return { ok: true, cuts: [point], kind: "fusion" };
    }
    return { ok: false, reason: "nothing" };
  }

  // Frees one member of a fused assembly as its own loose body, where it is.
  detach(entity, assembly) {
    const { RAPIER } = this;
    if (assembly.length === 1) {
      entity.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      return;
    }
    const world = this.worldPose(entity);
    this.byCollider.delete(entity.collider.handle);
    this.physics.removeCollider(entity.collider, false);
    const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(world.t.x, world.t.y, world.t.z).setRotation(world.q)
      .setLinearDamping(0.05).setAngularDamping(0.2).setCcdEnabled(true));
    this.attachCollider(entity, body, { t: ZERO, q: IDENTITY });
    // What's left: if nothing loose remains fused to anything, it stays as it was (fixed or loose).
    assembly[0] === entity ? assembly[1].body.wakeUp() : assembly[0].body.wakeUp();
  }

  // Splits a grafted span at the cut. Each half hangs from the post it was fused to.
  splitSpan(span, point) {
    const { piece } = span;
    const swing = piece.swing;
    const axisIndex = swing.axis === "z" ? 2 : 0;
    const pose = this.worldPose(span);
    const axisLocal = axisIndex === 2 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    const dir = qrotate(pose.q, axisLocal);
    const half = swing.length / 2;
    const rootEnd = sub(pose.t, scale(dir, half));
    const rel = sub(point, rootEnd);
    const along = rel.x * dir.x + rel.y * dir.y + rel.z * dir.z;
    // The far half hangs from where the span was fused (the anchor's landing); any overhang onto the
    // far deck goes with the cut.
    const reachLength = span.graftLanding
      ? Math.min(swing.length, length3(sub(span.graftLanding, rootEnd)) - 0.25) // pivot just off the far deck's lip
      : swing.length;
    const farEnd = add(rootEnd, scale(dir, reachLength));
    const s = Math.max(0.4, Math.min(reachLength - 0.4, along));
    const cut = add(rootEnd, scale(dir, s));

    const anchorId = span.graftedTo;
    const hinge = this.hinges.get(piece.id);
    this.removePiece(piece.id);
    this.fusions = this.fusions.filter(f => f.a !== piece.id && f.b !== piece.id);

    const make = (suffix, from, length, hangFrom, parentId, rootAnchor) => {
      const size = [...piece.size];
      size[axisIndex] = length;
      const centre = add(from, scale(dir, (suffix === "root" ? 1 : -1) * length / 2));
      const half = {
        ...piece,
        id: `${piece.id}-${suffix}`,
        name: `Cut ${piece.name.toLowerCase().replace(/^hanging /, "")}`,
        pos: [centre.x, centre.y, centre.z],
        rot: undefined,
        size,
        swing: { ...swing, root: [hangFrom.x, hangFrom.y, hangFrom.z], length, rootAnchor },
        scarred: true
      };
      const entity = this.addPiece(half);
      entity.body.setRotation(pose.q, true);
      entity.body.setTranslation(centre, true);
      this.addHinge({ piece: half.id, parent: parentId, at: [hangFrom.x, hangFrom.y, hangFrom.z], axis: hinge?.axis ?? [0, 0, 1] });
      this.events.push({ type: "added", entity });
      return entity;
    };
    const rootSide = make("root", rootEnd, s, rootEnd, hinge?.parent, swing.rootAnchor);
    const farSide = make("far", farEnd, reachLength - s, farEnd, anchorId, anchorId);
    return { ok: true, cuts: [cut], kind: "span", halves: [rootSide, farSide] };
  }

  // Sets a body's pose directly (used when a grafted vine pulls taut).
  place(entity, pose) {
    entity.body.setTranslation(pose.t, true);
    entity.body.setRotation(pose.q, true);
    entity.body.setLinvel(ZERO, true);
    entity.body.setAngvel(ZERO, true);
  }

  // Removes a piece's collider and body (for example the flood barrier once the channel drains).
  removePiece(id) {
    const entity = this.entities.get(id);
    if (!entity) return;
    if (entity.collider) this.byCollider.delete(entity.collider.handle);
    if (entity.body && this.assemblyOf(entity).length === 1) this.physics.removeRigidBody(entity.body);
    else if (entity.collider) this.physics.removeCollider(entity.collider, true);
    entity.body = null;
    entity.collider = null;
    entity.removed = true;
  }

  step(dt) {
    this.physics.timestep = dt;
    this.physics.step();
  }
}
