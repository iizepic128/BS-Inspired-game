// The monsoon: rain falling around the camera, and lightning that lights the canopy.
import * as THREE from "three";

const DROPS = 2200;
const BOX = 18;      // rain fills a box this wide around the camera
const FALL = 22;     // metres per second

export class Storm {
  constructor(scene, hemi, sound) {
    this.hemi = hemi;
    this.sound = sound;
    this.baseHemi = hemi.intensity;
    this.flash = 0;
    this.nextFlash = 6 + Math.random() * 10;

    const positions = new Float32Array(DROPS * 6);
    this.offsets = new Float32Array(DROPS * 3);
    for (let i = 0; i < DROPS; i += 1) {
      this.offsets[i * 3] = (Math.random() - 0.5) * BOX;
      this.offsets[i * 3 + 1] = Math.random() * BOX - BOX / 2;
      this.offsets[i * 3 + 2] = (Math.random() - 0.5) * BOX;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.rain = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x9fb8b0, transparent: true, opacity: 0.35 }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);
  }

  update(dt, camera) {
    const pos = this.rain.geometry.attributes.position.array;
    const o = this.offsets;
    const c = camera.position;
    for (let i = 0; i < DROPS; i += 1) {
      let y = o[i * 3 + 1] - FALL * dt;
      if (y < -BOX / 2) y += BOX;
      o[i * 3 + 1] = y;
      const x = c.x + o[i * 3], z = c.z + o[i * 3 + 2], wy = c.y + y;
      pos[i * 6] = x; pos[i * 6 + 1] = wy; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x + 0.04; pos[i * 6 + 4] = wy + 0.45; pos[i * 6 + 5] = z + 0.02;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;

    this.nextFlash -= dt;
    if (this.nextFlash <= 0) this.strike();
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const flicker = this.flash > 0 ? this.flash * (0.7 + Math.random() * 0.3) : 0;
    this.hemi.intensity = this.baseHemi + flicker * 4;
  }

  strike() {
    this.flash = 1;
    this.nextFlash = 9 + Math.random() * 16;
    this.sound?.play("thunder");
  }
}
