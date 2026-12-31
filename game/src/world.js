// Builds the physics side of a level from its plain-data pieces (see levels/opening.js).
// No three.js and no DOM here, so this file runs the same in the browser and in tests.

export const GRAVITY = -9.81;

function eulerToQuat([x, y, z] = [0, 0, 0]) {
  // XYZ order, matching three.js Euler's default.
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3
  };
}

function colliderDesc(RAPIER, piece) {
  if (piece.shape === "cylinder") {
    const [radius, height] = piece.size;
    return RAPIER.ColliderDesc.cylinder(height / 2, radius);
  }
  const [w, h, d] = piece.size;
  return RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
}

export class GameWorld {
  constructor(RAPIER, level) {
    this.RAPIER = RAPIER;
    this.level = level;
    this.physics = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    this.entities = new Map(); // piece id -> { piece, body, collider }
    this.byCollider = new Map(); // collider handle -> entity

    for (const piece of level.pieces) this.addPiece(piece);
    // One step so scene queries (rays, character movement) see every collider.
    this.physics.step();
  }

  addPiece(piece) {
    const { RAPIER } = this;
    const kind = piece.body ?? "static";
    const entity = { piece, body: null, collider: null };
    if (kind !== "none") {
      const rot = eulerToQuat(piece.rot);
      const bodyDesc = kind === "dynamic" ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
      bodyDesc.setTranslation(...piece.pos).setRotation(rot);
      if (kind === "dynamic") bodyDesc.setLinearDamping(0.05).setAngularDamping(0.2).setCcdEnabled(true);
      entity.body = this.physics.createRigidBody(bodyDesc);
      const desc = colliderDesc(RAPIER, piece).setFriction(0.8);
      if (kind === "dynamic" && piece.mass) {
        const [w, h, d] = piece.shape === "box" ? piece.size : [piece.size[0] * 2, piece.size[1], piece.size[0] * 2];
        desc.setDensity(piece.mass / (w * h * d));
      }
      entity.collider = this.physics.createCollider(desc, entity.body);
      this.byCollider.set(entity.collider.handle, entity);
    }
    this.entities.set(piece.id, entity);
    return entity;
  }

  entityForCollider(collider) {
    return collider ? this.byCollider.get(collider.handle) ?? null : null;
  }

  // Removes a piece's collider and body (for example the flood barrier once the channel drains).
  removePiece(id) {
    const entity = this.entities.get(id);
    if (!entity) return;
    if (entity.collider) this.byCollider.delete(entity.collider.handle);
    if (entity.body) this.physics.removeRigidBody(entity.body);
    entity.body = null;
    entity.collider = null;
    entity.removed = true;
  }

  step(dt) {
    this.physics.timestep = dt;
    this.physics.step();
  }
}
