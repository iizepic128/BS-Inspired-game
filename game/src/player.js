// First-person player: a kinematic capsule moved by Rapier's character controller.
// Input arrives as a plain object each step, so tests can drive the player without a browser.
//
//   input = { forward, right, lookX, lookY, jump, sprint }
//     forward/right: -1..1 move intent; lookX/lookY: radians to turn this step.

const RADIUS = 0.35;
const HALF_HEIGHT = 0.5;               // capsule cylinder half height; total height 1.7 m
const EYE_OFFSET = 0.62;               // eye height above the capsule centre
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 6.8;
const JUMP_SPEED = 6.5;              // about a metre of jump height: clears an 0.8 m step, not a 1.6 m ledge
const PLAYER_GRAVITY = -20;            // snappier than world gravity, as most first-person games are
const MAX_PITCH = Math.PI / 2 - 0.05;
const FOOTING_INTERVAL = 0.25;         // seconds between "last firm footing" checks
const FOOTING_MARGIN = 0.7;
const MASS = 70;            // a spot only counts as firm if the deck extends this far around it

export class Player {
  constructor(world, spawn) {
    this.world = world;
    const { RAPIER, physics } = world;
    const [x, y, z] = spawn.pos;
    const centreY = y + HALF_HEIGHT + RADIUS;
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, centreY, z));
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS), this.body);

    this.controller = physics.createCharacterController(0.02);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle((40 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((45 * Math.PI) / 180);
    this.controller.enableAutostep(0.4, 0.2, false);
    this.controller.enableSnapToGround(0.35);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(MASS);

    this.yaw = spawn.yaw ?? 0;         // 0 looks down -z
    this.pitch = -0.08;
    this.verticalSpeed = 0;
    this.grounded = false;
    this.footingTimer = 0;
    this.lastFirm = { x, y: centreY, z };
    this.events = [];                  // drained by the game each frame: { type: "fell" }
  }

  get position() {
    return this.body.translation();
  }

  get eye() {
    const p = this.body.translation();
    return { x: p.x, y: p.y + EYE_OFFSET, z: p.z };
  }

  // Unit vector the player is looking along.
  get lookDirection() {
    const cp = Math.cos(this.pitch);
    return { x: -Math.sin(this.yaw) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * cp };
  }

  update(dt, input) {
    this.clock = (this.clock ?? 0) + dt;
    this.yaw -= input.lookX ?? 0;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - (input.lookY ?? 0)));

    let forward = input.forward ?? 0;
    let right = input.right ?? 0;
    const len = Math.hypot(forward, right);
    if (len > 1) { forward /= len; right /= len; }
    const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const vx = (-sin * forward + cos * right) * speed;
    const vz = (-cos * forward - sin * right) * speed;

    // Jump only off real footing: touching a wall can read as grounded, and chaining jumps off walls
    // would let Mara climb anything.
    if (this.grounded && input.jump && this.verticalSpeed <= 0 && this.supported()) this.verticalSpeed = JUMP_SPEED;
    this.verticalSpeed += PLAYER_GRAVITY * dt;

    const desired = { x: vx * dt, y: this.verticalSpeed * dt, z: vz * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.verticalSpeed < 0) this.verticalSpeed = 0;
    // Bumping a ceiling stops upward motion.
    if (this.verticalSpeed > 0 && moved.y < desired.y * 0.5) this.verticalSpeed = 0;

    this.pressDown(dt);

    const p = this.body.translation();
    const next = { x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z };
    this.body.setNextKinematicTranslation(next);

    this.trackFooting(dt, next);
    if (next.y < this.world.level.fallLimitY) this.respawn();
  }

  // Is there something under her feet (not just beside her)?
  supported() {
    const { RAPIER, physics } = this.world;
    const p = this.body.translation();
    for (const [dx, dz] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const ray = new RAPIER.Ray({ x: p.x + dx, y: p.y, z: p.z + dz }, { x: 0, y: -1, z: 0 });
      if (physics.castRay(ray, HALF_HEIGHT + RADIUS + 0.12, true, undefined, undefined, this.collider)) return true;
    }
    return false;
  }

  // Mara's weight on whatever loose thing she stands on, pressed in where her feet touch it.
  // This is what makes an unfused heap slump and a precarious trunk roll out from under her.
  pressDown(dt) {
    const { RAPIER, physics } = this.world;
    const p = this.body.translation();
    const hit = physics.castRay(new RAPIER.Ray(p, { x: 0, y: -1, z: 0 }), HALF_HEIGHT + RADIUS + 0.15, true,
      undefined, undefined, this.collider);
    const body = hit?.collider?.parent();
    if (body && body.isDynamic()) {
      const point = { x: p.x, y: p.y - hit.timeOfImpact, z: p.z };
      body.applyImpulseAtPoint({ x: 0, y: -MASS * 9.81 * dt, z: 0 }, point, true);
      // A precarious trunk takes her weight for about half a second, then rolls out from under her.
      const entity = this.world.entityForCollider(hit.collider);
      if (entity?.piece.precarious && !entity.rolled) entity.trustedAt ??= this.clock;
    }
    for (const entity of this.world.entities.values()) {
      if (entity.trustedAt === undefined || entity.rolled || !entity.body?.isDynamic()) continue;
      if (this.clock - entity.trustedAt > 0.45) {
        entity.rolled = true;
        entity.body.applyImpulse({ x: 900, y: 0, z: 0 }, true);
        entity.body.applyTorqueImpulse({ x: 0, y: 0, z: -500 }, true);
      }
    }
  }

  // Remembers the last place the player stood on solid, static deck well away from an edge.
  trackFooting(dt, at) {
    this.footingTimer += dt;
    if (!this.grounded || this.footingTimer < FOOTING_INTERVAL) return;
    this.footingTimer = 0;
    const offsets = [[0, 0], [FOOTING_MARGIN, 0], [-FOOTING_MARGIN, 0], [0, FOOTING_MARGIN], [0, -FOOTING_MARGIN]];
    for (const [dx, dz] of offsets) {
      if (!this.firmBelow(at.x + dx, at.y, at.z + dz)) return;
    }
    this.lastFirm = { ...at };
  }

  firmBelow(x, y, z) {
    const { RAPIER, physics } = this.world;
    const ray = new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
    const reach = HALF_HEIGHT + RADIUS + 0.4;
    const hit = physics.castRay(ray, reach, true, undefined, undefined, this.collider);
    if (!hit) return false;
    const entity = this.world.entityForCollider(hit.collider);
    return !!entity && (entity.piece.body ?? "static") === "static" && (entity.piece.tags ?? []).includes("deck");
  }

  respawn() {
    const { x, y, z } = this.lastFirm;
    this.body.setTranslation({ x, y: y + 0.05, z }, true);
    this.body.setNextKinematicTranslation({ x, y: y + 0.05, z });
    this.verticalSpeed = 0;
    this.grounded = false;
    this.events.push({ type: "fell" });
  }
}
