// Draws a level with three.js and keeps moving pieces in step with physics.
import * as THREE from "three";
import { Storm } from "./storm.js";
import { makeTextures, textureKind } from "./textures.js";
import { dress } from "./dress.js";

const FOG = 0x0d1a17;

export class View {
  constructor(canvas, sound) {
    this.sound = sound;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 300);
    this.camera.rotation.order = "YXZ";
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  // Builds a fresh scene for a level's world. Called on every district change.
  load(world, level) {
    if (this.scene) this.dispose();
    this.world = world;
    const fog = level.sky?.fog ?? FOG;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(fog);
    this.scene.fog = new THREE.FogExp2(fog, level.sky?.density ?? 0.022);
    this.addLights();
    this.storm = new Storm(this.scene, this.hemi, this.sound);
    this.beacons = [];
    this.meshes = new Map(); // piece id -> mesh
    this.knots = [];         // graft knots: { mesh, entity, local } riding on a fused body
    this.draining = null;
    this.flareT = 0;
    this.residents = [];
    this.tine = this.makeTine();
    this.textures ??= makeTextures();
    this.textureCache = new Map();
    dress(this.scene, world, level);
    for (const [id, entity] of world.entities) this.addPiece(id, entity);
    for (const [id, entity] of world.entities) if (entity.hideMesh && this.meshes.get(id)) this.meshes.get(id).visible = false;
    if (this.fork) this.camera.remove(this.fork);
    this.fork = this.makeFork();
    this.camera.add(this.fork);
    this.scene.add(this.camera);
  }

  // A texture for a piece, repeated by its size so planks and bark keep a real-world scale.
  textureFor(piece) {
    const kind = textureKind(piece);
    if (!kind) return null;
    const key = `${kind}:${piece.color}`;
    if (!this.textureCache.has(key)) this.textureCache.set(key, this.textures[kind](piece.color ?? 0x888888));
    const t = this.textureCache.get(key).clone();
    t.needsUpdate = true;
    const [a, b] = piece.shape === "cylinder" ? [piece.size[0] * 2, piece.size[1]] : [Math.max(piece.size[0], piece.size[2]), Math.min(piece.size[0], piece.size[2])];
    t.repeat.set(Math.max(1, a / 2), Math.max(1, b / 2));
    return t;
  }

  // The grafting fork in Mara's hand: a handle, two tines, a resin bead, and a vial when carrying water.
  makeFork() {
    const g = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d45, metalness: 0.7, roughness: 0.35 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3b2a, roughness: 0.8 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.32, 8), wood);
    handle.rotation.x = Math.PI / 2; handle.position.z = 0.12;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), brass);
    yoke.position.z = -0.04;
    const tineGeo = new THREE.CylinderGeometry(0.008, 0.005, 0.22, 6);
    this.tines = [-1, 1].map(sx => {
      const t = new THREE.Mesh(tineGeo, brass);
      t.rotation.x = Math.PI / 2; t.position.set(sx * 0.04, 0, -0.15);
      g.add(t);
      return t;
    });
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xd07a20, emissiveIntensity: 1.5 }));
    this.bead.position.set(0, 0.03, 0.0);
    this.vial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 10),
      new THREE.MeshStandardMaterial({ color: 0x6fb3c4, transparent: true, opacity: 0.7, emissive: 0x2a6070, emissiveIntensity: 0.6 }));
    this.vial.position.set(0.05, 0.02, 0.05);
    this.vial.visible = false;
    g.add(handle, yoke, this.bead, this.vial);
    g.position.set(0.22, -0.2, -0.42);
    g.rotation.set(0.1, -0.15, 0);
    g.traverse(o => { o.castShadow = false; });
    this.forkAnim = { jab: 0, shear: 0 };
    return g;
  }

  jab() { this.forkAnim.jab = 1; }
  shear() { this.forkAnim.shear = 1; }

  dispose() {
    this.scene.traverse(obj => {
      obj.geometry?.dispose();
      if (obj.material) [].concat(obj.material).forEach(m => m.dispose());
    });
  }

  addLights() {
    // Grey-green sky light filtered through canopy, warm bounce from the bark below.
    this.hemi = new THREE.HemisphereLight(0x8fb3a4, 0x2a1d14, 1.1);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xf2e2c0, 1.6);
    sun.position.set(-20, 40, 12);
    sun.target.position.set(6, 0, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);
  }

  addPiece(id, entity) {
    const { piece } = entity;
    const tags = piece.tags ?? [];
    if (tags.includes("invisible") || piece.zone) return;
    if (tags.includes("resident")) return this.addResident(id, piece);

    const geometry = piece.shape === "cylinder"
      ? new THREE.CylinderGeometry(piece.size[0], piece.size[0], piece.size[1], 20)
      : new THREE.BoxGeometry(...piece.size);
    const isLamp = tags.includes("lamp");
    const isWater = tags.includes("water");
    const map = this.textureFor(piece);
    const material = new THREE.MeshStandardMaterial({
      map,
      color: map ? 0xffffff : piece.color ?? 0x888888,
      roughness: isWater ? 0.15 : 0.85,
      metalness: 0,
      emissive: isLamp ? piece.color : 0x000000,
      emissiveIntensity: isLamp ? 2.2 : 0,
      transparent: isWater,
      opacity: isWater ? 0.82 : 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...piece.pos);
    if (piece.rot) mesh.rotation.set(...piece.rot);
    if (piece.hidden) {
      mesh.visible = false;
      material.emissive = new THREE.Color(0x58d6c0);
      material.emissiveIntensity = 0.9;
      material.transparent = true;
      material.opacity = 0.75;
    }
    if (tags.includes("dry-water")) mesh.visible = false;
    mesh.castShadow = !isWater && !isLamp && !id.startsWith("canopy");
    mesh.receiveShadow = !isLamp;
    this.scene.add(mesh);
    this.meshes.set(id, mesh);

    if (isLamp) {
      // A brass cage around the lamp.
      const cage = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...piece.size.map(v => v * 1.35))),
        new THREE.LineBasicMaterial({ color: 0x8a6d3a }));
      cage.position.copy(mesh.position);
      this.scene.add(cage);
      const light = new THREE.PointLight(0xffb45a, tags.includes("beacon") ? 60 : 18, 14, 2);
      light.position.set(...piece.pos);
      this.scene.add(light);
      if (tags.includes("beacon")) this.beacons.push({ light, base: light.intensity });
    }
  }

  // A resident: a simple figure that turns to face Mara when she comes close.
  addResident(id, piece) {
    const group = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color: piece.color ?? 0x6b4f3a, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb08a6e, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 10), cloth);
    body.position.y = 0.73;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin);
    head.position.y = 1.55;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.1), skin);
    nose.position.set(0, 1.55, -0.18);
    group.add(body, head, nose);
    group.traverse(m => { m.castShadow = true; });
    group.position.set(piece.pos[0], piece.pos[1] - piece.size[1] / 2, piece.pos[2]);
    group.rotation.y = piece.facing ?? 0;
    this.scene.add(group);
    this.meshes.set(id, group);
    this.residents = this.residents ?? [];
    this.residents.push(group);
  }

  makeTine() {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xffa53a, emissiveIntensity: 3 })
    );
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  // A permanent knot of grown wood where two things were fused, or a dark scar where Prune cut.
  // Either rides on its body.
  addKnot(entity, point, scar = false) {
    if (!entity?.body) return;
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(scar ? 0.13 : 0.11, 0),
      scar
        ? new THREE.MeshStandardMaterial({ color: 0x2b1a12, roughness: 1 })
        : new THREE.MeshStandardMaterial({ color: 0x4c6b2f, roughness: 0.9, emissive: 0x1c2a10, emissiveIntensity: 0.6 })
    );
    mesh.castShadow = true;
    const t = entity.body.translation(), q = entity.body.rotation();
    const inv = new THREE.Quaternion(q.x, q.y, q.z, q.w).invert();
    const local = new THREE.Vector3(point.x - t.x, point.y - t.y, point.z - t.z).applyQuaternion(inv);
    this.knots.push({ mesh, entity, local });
    this.scene.add(mesh);
  }

  // Reacts to what the fork did since last frame.
  handleForkEvents(events) {
    for (const event of events) {
      if (event.type === "fused") for (const point of event.points) this.addKnot(event.b, point);
      if (event.type === "pruned") this.pendingScars = event; // placed once the world reports cut halves
    }
  }

  handleWorldEvents(events) {
    const added = [];
    for (const event of events) {
      if (event.type === "added") { this.addPiece(event.entity.piece.id, event.entity); added.push(event.entity); }
      if (event.type === "withered") this.removePiece(event.entity.piece.id);
      if (event.type === "revealed") { const m = this.meshes.get(event.entity.piece.id); if (m) m.visible = true; }
    }
    const prune = this.pendingScars;
    if (prune) {
      for (const point of prune.points) {
        if (added.length) for (const half of added) this.addKnot(half, point, true);
        else this.addKnot(prune.entity, point, true);
      }
      this.pendingScars = null;
    }
  }

  handleRunEvents(events) {
    for (const event of events) {
      if (event.type === "drain" && event.water) this.draining = { mesh: this.meshes.get(event.water), t: 0 };
      if (event.type === "door-open") this.removePiece("archive-door");
      if (event.type === "diverted") {
        for (const id of event.fill) { const m = this.meshes.get(id); if (m) m.visible = true; }
        for (const id of event.dry) { const m = this.meshes.get(id); if (m) m.visible = false; }
      }
      if (event.type === "drained") {
        const m = this.meshes.get(event.entity.piece.id);
        if (m?.material) { m.material.color.set(0x6b4a2a); m.material.emissiveIntensity = 0; }
      }
    }
  }

  removePiece(id) {
    const mesh = this.meshes.get(id);
    if (mesh) this.scene.remove(mesh);
    this.meshes.delete(id);
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // The Rain Mast's beacon flares, then settles.
  flare() {
    this.flareT = 1;
  }

  render(player, fork, dt = 1 / 60) {
    this.storm.update(dt, this.camera);
    if (this.flareT > 0) this.flareT = Math.max(0, this.flareT - dt / 2.5);
    for (const b of this.beacons) b.light.intensity = b.base * (1 + 8 * (this.flareT ?? 0)) * (0.85 + 0.15 * Math.sin(performance.now() / 300));
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    for (const [id, entity] of this.world.entities) {
      const mesh = this.meshes.get(id);
      if (!mesh) continue;
      if (entity.removed) { mesh.visible = false; continue; }
      if (!entity.body || ((entity.piece.body ?? "static") !== "dynamic" && !entity.dropped)) continue;
      const t = entity.body.translation(), q = entity.body.rotation();
      quat.set(q.x, q.y, q.z, q.w);
      pos.set(entity.local.t.x, entity.local.t.y, entity.local.t.z).applyQuaternion(quat);
      mesh.position.set(t.x + pos.x, t.y + pos.y, t.z + pos.z);
      mesh.quaternion.copy(quat).multiply(new THREE.Quaternion(entity.local.q.x, entity.local.q.y, entity.local.q.z, entity.local.q.w));
    }
    for (const knot of this.knots) {
      if (!knot.entity.body) { knot.mesh.visible = false; continue; }
      const t = knot.entity.body.translation(), q = knot.entity.body.rotation();
      quat.set(q.x, q.y, q.z, q.w);
      knot.mesh.position.copy(knot.local).applyQuaternion(quat).add(new THREE.Vector3(t.x, t.y, t.z));
    }
    if (this.draining?.mesh) {
      // The flood sinks over three seconds, then is gone.
      const d = this.draining;
      d.t = Math.min(1, d.t + dt / 3);
      d.base ??= { y: d.mesh.position.y, h: d.mesh.scale.y };
      d.mesh.scale.y = Math.max(0.02, 1 - d.t);
      d.mesh.position.y = d.base.y - (1 - d.mesh.scale.y) * (d.mesh.geometry.parameters.height / 2);
      if (d.t >= 1) { d.mesh.visible = false; this.draining = null; }
    }
    if (fork?.seated) {
      const p = fork.worldPoint(fork.seated);
      this.tine.position.set(p.x, p.y, p.z);
      this.tine.visible = true;
    } else {
      this.tine.visible = false;
    }
    const eye = player.eye;
    for (const r of this.residents ?? []) {
      const dx = eye.x - r.position.x, dz = eye.z - r.position.z;
      if (dx * dx + dz * dz < 16) {
        const want = Math.atan2(-dx, -dz);
        let d = want - r.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        r.rotation.y += d * Math.min(1, dt * 4);
      }
    }
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0);
    if (this.fork) {
      const a = this.forkAnim;
      a.jab = Math.max(0, a.jab - dt * 5);
      a.shear = Math.max(0, a.shear - dt * 3);
      const bob = Math.sin(performance.now() / 260) * 0.004;
      this.fork.position.set(0.22 - a.shear * 0.2, -0.2 + bob + a.shear * 0.08, -0.42 - Math.sin(a.jab * Math.PI) * 0.12);
      const close = Math.sin(a.shear * Math.PI) * 0.035;
      this.tines[0].position.x = -0.04 + close;
      this.tines[1].position.x = 0.04 - close;
      this.vial.visible = !!this.carrying;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
