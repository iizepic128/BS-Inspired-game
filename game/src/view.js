// Draws a level with three.js and keeps moving pieces in step with physics.
import * as THREE from "three";

const FOG = 0x0d1a17;

export class View {
  constructor(canvas, world) {
    this.world = world;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(FOG);
    this.scene.fog = new THREE.FogExp2(FOG, 0.022);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 300);
    this.camera.rotation.order = "YXZ";

    this.addLights();
    this.meshes = new Map(); // piece id -> mesh
    for (const [id, entity] of world.entities) this.addPiece(id, entity);
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  addLights() {
    // Grey-green sky light filtered through canopy, warm bounce from the bark below.
    this.scene.add(new THREE.HemisphereLight(0x8fb3a4, 0x2a1d14, 1.1));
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
    if (tags.includes("invisible")) return;

    const geometry = piece.shape === "cylinder"
      ? new THREE.CylinderGeometry(piece.size[0], piece.size[0], piece.size[1], 20)
      : new THREE.BoxGeometry(...piece.size);
    const isLamp = tags.includes("lamp");
    const isWater = tags.includes("water");
    const material = new THREE.MeshStandardMaterial({
      color: piece.color ?? 0x888888,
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
    mesh.castShadow = !isWater && !isLamp && !id.startsWith("canopy");
    mesh.receiveShadow = !isLamp;
    this.scene.add(mesh);
    this.meshes.set(id, mesh);

    if (isLamp) {
      const light = new THREE.PointLight(0xffb45a, tags.includes("beacon") ? 60 : 18, 14, 2);
      light.position.set(...piece.pos);
      this.scene.add(light);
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

  render(player) {
    for (const [id, entity] of this.world.entities) {
      if (!entity.body || !entity.body.isDynamic()) continue;
      const mesh = this.meshes.get(id);
      if (!mesh) continue;
      mesh.position.copy(entity.body.translation());
      mesh.quaternion.copy(entity.body.rotation());
    }
    const eye = player.eye;
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.rotation.set(player.pitch, player.yaw, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
