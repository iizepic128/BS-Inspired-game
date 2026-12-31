// Builds the physics side of a level from its plain-data pieces (see levels/opening.js),
// and owns the rules for fusing them. No three.js and no DOM here, so this file runs the
// same in the browser and in tests.
//
// Each piece becomes an entity: { piece, body, collider, local }. `local` is the piece's pose
// relative to its body. It starts as identity; when two loose things are fused, the second
// one's collider moves onto the first one's body, so they become a single rigid body.

import { IDENTITY, ZERO, qeuler, compose, relative } from "./math.js";

export const GRAVITY = -9.81;

export function colliderDesc(RAPIER, piece) {
  if (piece.shape === "cylinder") {
    const [radius, height] = piece.size;
    return RAPIER.ColliderDesc.cylinder(height / 2, radius);
  }
  const [w, h, d] = piece.size;
  return RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
}

function density(piece) {
  if (!piece.mass) return 1;
  const [w, h, d] = piece.shape === "box" ? piece.size : [piece.size[0] * 2, piece.size[1], piece.size[0] * 2];
  return piece.mass / (w * h * d);
}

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
      const bodyDesc = kind === "dynamic" ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
      bodyDesc.setTranslation(...piece.pos).setRotation(qeuler(piece.rot));
      if (kind === "dynamic") bodyDesc.setLinearDamping(0.05).setAngularDamping(0.2).setCcdEnabled(true);
      entity.body = this.physics.createRigidBody(bodyDesc);
      this.attachCollider(entity, entity.body, entity.local);
    }
    this.entities.set(piece.id, entity);
    return entity;
  }

  attachCollider(entity, body, local) {
    const desc = colliderDesc(this.RAPIER, entity.piece)
      .setFriction(0.8)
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
