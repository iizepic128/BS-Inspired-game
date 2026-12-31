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
    this.renderer.toneMappingExposure = 1.28;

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
    // A cloudy sky dome (Spark shows storm clouds over the canopy); the fog fades into its horizon.
    const horizon = new THREE.Color(fog).lerp(new THREE.Color(0x6a8192), 0.5);
    this.scene.background = horizon.clone();
    this.scene.fog = new THREE.FogExp2(horizon.clone().multiplyScalar(0.72), (level.sky?.density ?? 0.022) * 0.7);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16),
      new THREE.MeshBasicMaterial({ map: skyTexture(horizon, level.id ?? "x"), side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    this.addLights(level);
    this.storm = new Storm(this.scene, this.hemi, this.sound);
    this.beacons = [];
    this.meshes = new Map(); // piece id -> mesh
    this.owned = [];         // meshes that go when the piece they belong to goes (a pod's husk)
    this.chainPieces = [];   // per hanging-span segment: meshes riding on that segment
    this.chains = level.chains ?? [];
    for (const l of level.lights ?? []) {
      // Spark's point lights: intensity and range as set there, with a softer falloff.
      const light = new THREE.PointLight(l.color, l.intensity * 1.6, l.range, 1.6);
      light.position.set(...l.pos);
      this.scene.add(light);
    }
    this.knots = [];         // graft knots: { mesh, entity, local } riding on a fused body
    this.strands = [];       // living strands between two grafted points: { mesh, a, aLocal, b, bLocal, t }
    this.pulls = [];         // spans drawing up taut after a graft: { entity, from, to, t }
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

  // An image texture from textures/ (made by tools/gen-textures.py), shared, cloned per repeat.
  fileTex(kind, rx = 1, ry = 1, normal = false) {
    this.fileCache ??= new Map();
    const file = `textures/${kind}${normal ? "_n" : ""}.jpg`;
    if (!this.fileCache.has(file)) {
      const t = new THREE.TextureLoader().load(new URL(`../${file}`, import.meta.url).href);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (!normal) t.colorSpace = THREE.SRGBColorSpace;
      this.fileCache.set(file, t);
    }
    const t = this.fileCache.get(file).clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
  }

  // Texture maps for a piece, repeated by its size so planks and bark keep a real-world scale.
  textureFor(piece) {
    const kind = piece.texture === undefined ? textureKind(piece) : piece.texture;
    if (!kind || !["planks", "bark", "stone", "rock", "moss", "leaves", "brass", "rope", "canvas"].includes(kind)) return null;
    const tile = { planks: 2.4, bark: 2.5, stone: 3, rock: 6, moss: 4, leaves: 3, brass: 1, rope: 1, canvas: 3, water: 8 }[kind] ?? 2;
    const [a, b] = piece.shape === "cylinder"
      ? [piece.size[0] * 2 * Math.PI, piece.size[1]]
      : [Math.max(piece.size[0], piece.size[2]), kind === "bark" ? piece.size[1] : Math.min(piece.size[0], piece.size[2])];
    const rx = Math.max(0.5, a / tile), ry = Math.max(0.5, b / tile);
    return { map: this.fileTex(kind, rx, ry), normalMap: this.fileTex(kind, rx, ry, true), kind };
  }

  // The grafting fork in Mara's hand: a handle, two tines, a resin bead, and a vial when carrying water.
  makeFork() {
    const g = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d45, metalness: 0.7, roughness: 0.35 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3b2a, roughness: 0.8 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.42, 10), wood);
    handle.rotation.x = Math.PI / 2; handle.position.z = 0.17;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), brass);
    yoke.position.z = -0.04;
    const tineGeo = new THREE.CylinderGeometry(0.008, 0.005, 0.22, 6);
    this.tines = [-1, 1].map(sx => {
      const t = new THREE.Mesh(tineGeo, brass);
      t.rotation.x = Math.PI / 2; t.position.set(sx * 0.04, 0, -0.15);
      g.add(t);
      return t;
    });
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xffb04a, emissive: 0xd07a20, emissiveIntensity: 0.8 }));
    this.bead.position.set(0, 0.016, -0.04);
    this.vial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 10),
      new THREE.MeshStandardMaterial({ color: 0x6fb3c4, transparent: true, opacity: 0.7, emissive: 0x2a6070, emissiveIntensity: 0.6 }));
    this.vial.position.set(0.05, 0.02, 0.05);
    this.vial.visible = false;
    g.add(handle, yoke, this.bead, this.vial);
    g.position.set(0.24, -0.24, -0.6);
    g.rotation.set(0.25, 0.35, 0.15);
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

  addLights(level = {}) {
    // Grey-green sky light filtered through canopy, warm bounce from the bark below.
    // Warmed toward Spark's golden lamplight look: sky light a little bluer and brighter, sun more amber.
    const hemiSky = new THREE.Color(level.hemi?.[0] ?? 0x8fb3a4).lerp(new THREE.Color(0xa9bccb), 0.35);
    const hemiGround = new THREE.Color(level.hemi?.[1] ?? 0x2a1d14).lerp(new THREE.Color(0x4a3420), 0.4);
    this.hemi = new THREE.HemisphereLight(hemiSky, hemiGround, (level.hemi?.[2] ?? 1.1) * 1.15);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(new THREE.Color(level.sun?.[0] ?? 0xf2e2c0).lerp(new THREE.Color(0xffd29a), 0.4), (level.sun?.[1] ?? 1.6) * 1.2);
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
    if ((tags.includes("pod") || piece.use === "resin-bloom") && !piece.hidden) {
      // Resin glows: a small amber light at each pod or bloom, so they read from across a deck.
      const glow = new THREE.PointLight(0xffa040, 5, 5, 1.8);
      glow.position.set(piece.pos[0], piece.pos[1] + 0.3, piece.pos[2]);
      this.scene.add(glow);
      this.podGlows = this.podGlows ?? [];
      this.podGlows.push({ light: glow, id, phase: (piece.pos[0] + piece.pos[2]) % 6 });
    }
    if (tags.includes("invisible") || tags.includes("invisible-mesh") || piece.zone) return;
    if (tags.includes("resident")) return this.addResident(id, piece);
    if (piece.shape === "label") return this.addLabel(id, piece);
    const mesh = this.meshFor(piece);
    mesh.position.set(...piece.pos);
    if (piece.rot) mesh.rotation.set(...piece.rot);
    for (const part of piece.parts ?? []) {
      const m = this.meshFor(part);
      m.position.set(...part.pos);
      if (part.rot) m.rotation.set(...part.rot);
      mesh.add(m);
    }
    if (piece.hidden) {
      mesh.visible = false;
      mesh.material.emissive = new THREE.Color(0x58d6c0);
      mesh.material.emissiveIntensity = 0.9;
      mesh.material.transparent = true;
      mesh.material.opacity = 0.75;
    }
    if (tags.includes("dry-water")) mesh.visible = false;
    this.scene.add(mesh);
    this.meshes.set(id, mesh);
    if (piece.of) this.owned.push({ mesh, of: piece.of });
    if (piece.chain) (this.chainPieces[piece.chain.index] ??= []).push({ mesh, local: piece.chain });

    if (tags.includes("lamp")) {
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

  // Spark's world-space text (banners, signs): drawn into a canvas and laid on a plane, lines split on "\n".
  addLabel(id, piece) {
    const [w, h] = piece.size;
    const canvas = document.createElement("canvas");
    canvas.width = 1024; canvas.height = Math.max(64, Math.round(1024 * h / w));
    const ctx = canvas.getContext("2d");
    const lines = String(piece.text).split("\n");
    const color = piece.color ?? "#ffe08a";
    let size = Math.floor(canvas.height / (lines.length * 1.6));
    const font = px => `${piece.bold === false ? "" : "bold "}${px}px ${piece.font ?? "'Trebuchet MS', 'Helvetica Neue', Arial, sans-serif"}`;
    ctx.font = font(size);
    while (size > 10 && Math.max(...lines.map(l => ctx.measureText(l).width)) > canvas.width * 0.8) { size -= 2; ctx.font = font(size); }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = size * 0.12; ctx.shadowOffsetY = size * 0.04;
    const light = new THREE.Color(color).getHSL({}).l > 0.45;
    ctx.lineJoin = "round"; ctx.lineWidth = size * 0.14;
    ctx.strokeStyle = light ? "rgba(20,12,6,0.85)" : "rgba(255,238,200,0.55)";
    const at = i => canvas.height / 2 + (i - (lines.length - 1) / 2) * size * 1.15;
    lines.forEach((l, i) => ctx.strokeText(l, canvas.width / 2, at(i)));
    ctx.shadowColor = "transparent";
    ctx.fillStyle = color;
    lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, at(i)));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.position.set(...piece.pos);
    if (piece.rot) mesh.rotation.set(...piece.rot);
    mesh.translateZ(piece.offset ?? 0.25);   // stand just proud of the board it is painted on
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    if (piece.sides === 2) {                 // a board readable from both faces
      const back = mesh.clone();
      back.position.set(...piece.pos);
      back.rotation.copy(mesh.rotation);
      back.rotateY(Math.PI);
      back.translateZ(piece.offset ?? 0.25);
      this.scene.add(back);
    }
    this.meshes.set(id, mesh);
  }

  // One mesh for a piece or a part: its shape, its texture kind and its tint (Spark's material colour).
  meshFor(piece) {
    const tags = piece.tags ?? [];
    const s = piece.size;
    const geometry = {
      cylinder: () => new THREE.CylinderGeometry(s[0], s[0], s[1], 20),
      sphere: () => { const g = new THREE.SphereGeometry(0.5, 20, 14); g.scale(s[0], s[1], s[2]); return g; },
      capsule: () => { const g = new THREE.CapsuleGeometry(0.5, 1, 6, 12); g.scale(s[0], s[1] / 2, s[2]); return g; },
      quad: () => new THREE.PlaneGeometry(s[0], s[1])
    }[piece.shape]?.() ?? new THREE.BoxGeometry(...s);
    const isLamp = tags.includes("lamp");
    const kind = piece.texture === undefined ? (tags.includes("water") ? "water" : null) : piece.texture;
    const tint = new THREE.Color(piece.tint ?? piece.color ?? 0x888888);
    let material;
    if (isLamp || kind === "glow") {
      material = new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: isLamp ? 2.2 : 1.6, roughness: 0.4 });
    } else if (kind === "water") {
      material = new THREE.MeshStandardMaterial({ color: piece.tint ?? 0x1c4a52, roughness: 0.22, metalness: 0.15, transparent: true,
        opacity: piece.opacity ?? 0.85, normalMap: this.fileTex("water", s[0] / 6, (s[2] ?? s[1]) / 6, true) });
    } else if (kind === "decal") {
      material = new THREE.MeshBasicMaterial({ color: 0x140e0a, transparent: true, opacity: 0.55, depthWrite: false });
    } else if (kind === "leafcard") {
      material = new THREE.MeshStandardMaterial({ map: this.fileTex("leaves", 1, 1), color: tint, side: THREE.DoubleSide, roughness: 0.8 });
    } else {
      const tex = (piece.texture !== undefined || piece.color !== undefined) ? this.textureFor(piece) : null;
      const color = tex ? (piece.tint !== undefined ? tint : tint.lerp(new THREE.Color(0xffffff), 0.55)) : tint;
      material = new THREE.MeshStandardMaterial({
        map: tex?.map ?? null, normalMap: tex?.normalMap ?? null, color,
        roughness: tex?.kind === "brass" ? 0.45 : 0.88, metalness: tex?.kind === "brass" ? 0.55 : 0,
        transparent: (piece.opacity ?? 1) < 1, opacity: piece.opacity ?? 1
      });
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = !isLamp && kind !== "water" && kind !== "decal" && !(piece.id ?? "").startsWith("canopy");
    mesh.receiveShadow = !isLamp && kind !== "glow";
    return mesh;
  }

  // A resident: a simple figure that turns to face Mara when she comes close.
  addResident(id, piece) {
    // A resident: coat, trousers, boots, arms, a face, and a hat, cap or hair. Details are picked from
    // the resident's id so each one looks the same every visit. Turns to face Mara.
    let st = [...String(id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 11);
    const r = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pick = list => list[Math.floor(r() * list.length)];
    const group = new THREE.Group();
    const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
    const coatCol = new THREE.Color(piece.color ?? 0x4a3b2a);
    const coat = mat(coatCol), lining = mat(coatCol.clone().multiplyScalar(0.55));
    const trousers = mat(pick([0x2a2620, 0x33302a, 0x26292c, 0x3a3024])), boots = mat(0x1a1410, 0.6);
    const skin = mat(pick([0xe2b996, 0xc99a74, 0xa8774f, 0x7d5338, 0x5a3a26]), 0.7);
    const hairCol = mat(pick([0x1c1410, 0x3b2a1c, 0x6a4a2c, 0x8f8f8f, 0x2a1c14]), 0.9);
    const hatMat = mat(pick([0x2b231b, 0x3a3226, 0x1f2a24, 0x4a3a2a]));
    const brass = mat(0xb88f47, 0.4), eye = mat(0x14100c, 0.4);
    const scarf = r() < 0.5 ? mat(pick([0x7a2e24, 0x2e5a4a, 0x8a6a2a, 0x3a4a6a])) : null;
    const add = (geo, m, x, y, z, rx = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.rotation.x = rx; group.add(mesh); return mesh; };
    const long = r() < 0.6, k = 0.94 + r() * 0.12;
    for (const sx of [-0.1, 0.1]) {
      add(new THREE.CylinderGeometry(0.065, 0.055, 0.78, 8), trousers, sx, 0.47, 0);
      add(new THREE.BoxGeometry(0.11, 0.08, 0.21), boots, sx, 0.04, -0.03);
    }
    const body = add(new THREE.CylinderGeometry(0.19, long ? 0.27 : 0.23, long ? 0.92 : 0.66, 14), coat, 0, long ? 1.04 : 1.16, 0);
    body.scale.z = 0.78;
    add(new THREE.CylinderGeometry(0.16, 0.19, 0.16, 14), coat, 0, 1.52, 0).scale.z = 0.8;   // shoulders
    for (const sx of [-1, 1]) {                                                             // lapels
      const lap = add(new THREE.BoxGeometry(0.07, 0.3, 0.02), lining, sx * 0.06, 1.42, -0.15);
      lap.rotation.z = sx * 0.35;
    }
    for (let i = 0; i < 3; i += 1) add(new THREE.SphereGeometry(0.014, 6, 4), brass, 0, 1.3 - i * 0.13, -0.17);
    add(new THREE.BoxGeometry(0.38, 0.045, 0.3), lining, 0, 1.02, 0);                        // belt
    for (const sx of [-0.23, 0.23]) {
      const arm = add(new THREE.CylinderGeometry(0.055, 0.048, 0.6, 8), coat, sx, 1.23, -0.03);
      arm.rotation.z = sx > 0 ? -0.1 : 0.1; arm.rotation.x = 0.12;
      add(new THREE.SphereGeometry(0.048, 8, 6), skin, sx * 1.1, 0.92, -0.07);
    }
    if (scarf) add(new THREE.TorusGeometry(0.085, 0.035, 6, 14), scarf, 0, 1.62, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), skin, 0, 1.64, 0);               // neck
    const head = add(new THREE.SphereGeometry(0.11, 16, 12), skin, 0, 1.77, 0);
    head.scale.set(0.95, 1.12, 1);
    add(new THREE.BoxGeometry(0.03, 0.04, 0.05), skin, 0, 1.76, -0.11);                     // nose
    for (const sx of [-0.04, 0.04]) add(new THREE.SphereGeometry(0.013, 6, 4), eye, sx, 1.795, -0.1);
    const top = pick(["hat", "hat", "cap", "hair"]);
    if (top === "hat") {
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), hatMat, 0, 1.88, 0);
      add(new THREE.CylinderGeometry(0.11, 0.12, 0.13 + r() * 0.06, 14), hatMat, 0, 1.95, 0);
    } else if (top === "cap") {
      const cap = add(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat, 0, 1.84, 0.01);
      cap.scale.set(1.05, 0.7, 1.1);
      add(new THREE.BoxGeometry(0.18, 0.015, 0.09), hatMat, 0, 1.845, -0.12);               // peak
    } else {
      const hair = add(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairCol, 0, 1.79, 0.015);
      hair.scale.set(1, 1.1, 1.05);
    }
    group.scale.setScalar(k);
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

  localOn(entity, point) {
    const t = entity.body.translation(), q = entity.body.rotation();
    const inv = new THREE.Quaternion(q.x, q.y, q.z, q.w).invert();
    return new THREE.Vector3(point.x - t.x, point.y - t.y, point.z - t.z).applyQuaternion(inv);
  }

  worldOn(entity, local) {
    const t = entity.body.translation(), q = entity.body.rotation();
    return local.clone().applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w)).add(new THREE.Vector3(t.x, t.y, t.z));
  }

  // A vine strand grows between two grafted points over 1.4 s and stays, riding on both.
  addStrand(a, pa, b, pb) {
    if (!a?.body || !b?.body) return;
    this.strandMat ??= new THREE.MeshStandardMaterial({ color: 0x5d7a2e, roughness: 0.85, map: this.fileTex?.("bark", 1, 3) ?? null });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1), this.strandMat);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.strands.push({ mesh, a, aLocal: this.localOn(a, pa), b, bLocal: this.localOn(b, pb), t: 0 });
    this.addKnot(a, pa);
  }

  updateStrands(dt) {
    const up = new THREE.Vector3(0, 1, 0);
    for (const s of this.strands) {
      if (!s.a.body || !s.b.body) { s.mesh.visible = false; continue; }
      s.t = Math.min(1, s.t + dt / 1.4);
      const k = 1 - (1 - s.t) * (1 - s.t);
      const pa = this.worldOn(s.a, s.aLocal), pb = this.worldOn(s.b, s.bLocal);
      const dir = pb.clone().sub(pa);
      const len = dir.length();
      s.mesh.visible = len > 0.06;
      if (!s.mesh.visible) continue;
      const w = 0.025 + 0.045 * k;
      s.mesh.position.copy(pa).addScaledVector(dir, 0.5 * k);
      s.mesh.quaternion.setFromUnitVectors(up, dir.normalize());
      s.mesh.scale.set(w, len * k, w);
    }
    for (const p of [...this.pulls]) {
      // The span draws up from where it hung to taut, the way Spark's GraftSpan pulls.
      p.t = Math.min(1, p.t + dt / 2.2);
      const e = 1 - Math.pow(1 - p.t, 3);
      const mesh = this.meshes.get(p.entity.piece.id);
      if (mesh) {
        const qf = new THREE.Quaternion(p.from.q.x, p.from.q.y, p.from.q.z, p.from.q.w), qt = new THREE.Quaternion(p.to.q.x, p.to.q.y, p.to.q.z, p.to.q.w);
        mesh.position.set(p.from.t.x + (p.to.t.x - p.from.t.x) * e, p.from.t.y + (p.to.t.y - p.from.t.y) * e, p.from.t.z + (p.to.t.z - p.from.t.z) * e);
        mesh.quaternion.copy(qf).slerp(qt, e);
      }
      if (p.t >= 1) this.pulls.splice(this.pulls.indexOf(p), 1);
    }
  }

  // A hanging span made of segments draws up taut, nearest the root first, as Spark's GraftSpan does.
  updateChain(dt) {
    const pull = this.chainPull;
    if (!pull || pull.done) return;
    const chain = this.chains.find(c => c.span === pull.name);
    if (!chain) return;
    pull.t = Math.min(1, pull.t + dt / (chain.pullTime ?? 1.8));
    const n = chain.segments.length;
    const ease = x => 1 - Math.pow(1 - x, 3);
    const q = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), p = new THREE.Vector3();
    chain.segments.forEach((seg, i) => {
      const k = ease(Math.min(1, Math.max(0, pull.t * 1.35 - (i / n) * 0.35)));
      qa.set(...seg.hang.q); qb.set(...seg.taut.q);
      q.copy(qa).slerp(qb, k);
      p.set(...seg.hang.t).lerp(new THREE.Vector3(...seg.taut.t), k);
      for (const { mesh, local } of this.chainPieces[i] ?? []) {
        const lq = new THREE.Quaternion(...local.q);
        mesh.position.copy(new THREE.Vector3(...local.t).applyQuaternion(q)).add(p);
        mesh.quaternion.copy(q).multiply(lq);
      }
    });
    if (pull.t >= 1) pull.done = true;
  }

  // Reacts to what the fork did since last frame.
  handleForkEvents(events) {
    for (const event of events) {
      if (event.type === "fused") for (const point of event.points) this.addKnot(event.b, point);
      if (event.type === "strand" || event.type === "growing") this.addStrand(event.a, event.points[0], event.b, event.points[1], event.type === "growing");
      if (event.type === "fused" && event.pull?.chain) this.chainPull = { name: event.pull.chain, t: 0 };
      else if (event.type === "fused" && event.pull) this.pulls.push({ entity: event.a, from: event.pull.from, to: event.pull.to, t: 0 });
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
    this.sky.position.copy(this.camera.position);
    for (const g of this.podGlows ?? []) {
      const e = this.world.entities.get(g.id);
      g.light.intensity = e?.removed || e?.harvested ? 0 : 5 * (0.8 + 0.2 * Math.sin(performance.now() / 700 + g.phase));
    }
    if (this.flareT > 0) this.flareT = Math.max(0, this.flareT - dt / 2.5);
    for (const b of this.beacons) b.light.intensity = b.base * (1 + 8 * (this.flareT ?? 0)) * (0.85 + 0.15 * Math.sin(performance.now() / 300));
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    for (const [id, entity] of this.world.entities) {
      const mesh = this.meshes.get(id);
      if (!mesh) continue;
      if (entity.removed) { if (!entity.piece.chain) mesh.visible = false; continue; }
      if (!entity.body || (!["dynamic", "kinematic"].includes(entity.piece.body ?? "static") && !entity.dropped)) continue;
      const t = entity.body.translation(), q = entity.body.rotation();
      quat.set(q.x, q.y, q.z, q.w);
      pos.set(entity.local.t.x, entity.local.t.y, entity.local.t.z).applyQuaternion(quat);
      mesh.position.set(t.x + pos.x, t.y + pos.y, t.z + pos.z);
      mesh.quaternion.copy(quat).multiply(new THREE.Quaternion(entity.local.q.x, entity.local.q.y, entity.local.q.z, entity.local.q.w));
    }
    for (const o of this.owned) {
      const owner = this.world.entities.get(o.of);
      if (owner?.removed) o.mesh.visible = false;
    }
    this.updateChain(dt);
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
    this.updateStrands(dt);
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
      this.fork.position.set(0.24 - a.shear * 0.2, -0.24 + bob + a.shear * 0.08, -0.6 - Math.sin(a.jab * Math.PI) * 0.14);
      const close = Math.sin(a.shear * Math.PI) * 0.035;
      this.tines[0].position.x = -0.04 + close;
      this.tines[1].position.x = 0.04 - close;
      this.vial.visible = !!this.carrying;
    }
    this.renderer.render(this.scene, this.camera);
  }
}

// The sky: a top-to-horizon gradient with soft grey cloud banks, drawn once per district (seeded by its id).
function skyTexture(horizon, seed) {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const g = c.getContext("2d");
  let st = [...seed].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const r = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
  const top = new THREE.Color(0x2a4a68), hz = horizon.clone().lerp(new THREE.Color(0x9fb0bb), 0.2);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, `#${top.getHexString()}`);
  grad.addColorStop(0.75, `#${top.clone().lerp(hz, 0.7).getHexString()}`);
  grad.addColorStop(1, `#${hz.getHexString()}`);
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 256);
  const low = g.createLinearGradient(0, 256, 0, 330);       // below the horizon: down to the fog colour
  low.addColorStop(0, `#${hz.getHexString()}`); low.addColorStop(1, `#${horizon.clone().multiplyScalar(0.72).getHexString()}`);
  g.fillStyle = low; g.fillRect(0, 256, 1024, 256);
  // Cloud banks: soft radial puffs (no canvas blur, which is slow), denser toward the horizon.
  for (let i = 0; i < 220; i += 1) {
    const y = 40 + Math.pow(r(), 0.7) * 215, x = r() * 1024, w = 40 + r() * 120, h = 10 + r() * 26;
    const shade = (r() < 0.5 ? 70 + r() * 50 : 150 + r() * 60) | 0, a = (0.25 + r() * 0.3).toFixed(2);
    for (const dx of [0, -1024, 1024]) {
      g.save(); g.translate(x + dx, y); g.scale(1, h / w);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, w);
      rg.addColorStop(0, `rgba(${shade},${shade + 8},${shade + 14},${a})`);
      rg.addColorStop(1, `rgba(${shade},${shade + 8},${shade + 14},0)`);
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, w, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
