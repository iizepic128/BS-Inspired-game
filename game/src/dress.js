// Scene dressing: ferns along deck edges, moss clumps, hanging vines, a layered canopy and mist over
// the sinkhole. Pure decoration (no colliders), placed with a seeded random so a district always
// looks the same.
import * as THREE from "three";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hash = str => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 17);

export function dress(scene, world, level) {
  const r = rng(hash(level.id ?? "x"));
  const decks = [...world.entities.values()].filter(e => (e.piece.tags ?? []).includes("deck") && e.piece.shape === "box" && !e.piece.rot);

  // Ferns: a few crossed leaf planes along each deck's long edges.
  const fernGeo = new THREE.ConeGeometry(0.35, 0.7, 5, 1, true);
  fernGeo.translate(0, 0.35, 0);
  const fernMat = new THREE.MeshStandardMaterial({ color: 0x3f6b33, roughness: 0.9, side: THREE.DoubleSide });
  const ferns = [];
  const moss = [];
  for (const d of decks) {
    const [x, y, z] = d.piece.pos, [w, h, dd] = d.piece.size;
    const top = y + h / 2;
    const count = Math.round((w + dd) * 0.6);
    for (let i = 0; i < count; i += 1) {
      const alongX = r() < w / (w + dd);
      const side = r() < 0.5 ? -1 : 1;
      const px = alongX ? x + (r() - 0.5) * w * 0.95 : x + side * (w / 2 - 0.25);
      const pz = alongX ? z + side * (dd / 2 - 0.25) : z + (r() - 0.5) * dd * 0.95;
      ferns.push([px, top, pz, 0.6 + r() * 0.8, r() * Math.PI]);
    }
    for (let i = 0; i < Math.round(w * dd * 0.04); i += 1) {
      moss.push([x + (r() - 0.5) * w * 0.9, top, z + (r() - 0.5) * dd * 0.9, 0.3 + r() * 0.5]);
    }
  }
  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, Math.max(1, ferns.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  ferns.forEach(([x, y, z, k, a], i) => {
    q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, a, (r() - 0.5) * 0.4));
    m.compose(p.set(x, y, z), q, s.set(k * 1.4, k, k * 1.4));
    fernMesh.setMatrixAt(i, m);
  });
  fernMesh.count = ferns.length;
  scene.add(fernMesh);

  const mossGeo = new THREE.IcosahedronGeometry(0.5, 1);
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x3d5a2c, roughness: 1 });
  const mossMesh = new THREE.InstancedMesh(mossGeo, mossMat, Math.max(1, moss.length));
  moss.forEach(([x, y, z, k], i) => {
    m.compose(p.set(x, y + 0.02, z), q.identity(), s.set(k * 1.3, k * 0.22, k));
    mossMesh.setMatrixAt(i, m);
  });
  mossMesh.count = moss.length;
  mossMesh.receiveShadow = true;
  scene.add(mossMesh);

  // Hanging vines around the giant trunks and from the canopy.
  const trunks = [...world.entities.values()].filter(e => /trunk/.test(e.piece.id) && e.piece.shape === "cylinder");
  const vineGeo = new THREE.CylinderGeometry(0.04, 0.06, 1, 5);
  vineGeo.translate(0, -0.5, 0);
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x31492a, roughness: 0.95 });
  const vines = [];
  for (const t of trunks) {
    const [x, , z] = t.piece.pos, rad = t.piece.size[0];
    for (let i = 0; i < 10; i += 1) {
      const a = r() * Math.PI * 2;
      vines.push([x + Math.cos(a) * (rad + 0.4 + r() * 2), 18 + r() * 6, z + Math.sin(a) * (rad + 0.4 + r() * 2), 8 + r() * 20]);
    }
  }
  const vineMesh = new THREE.InstancedMesh(vineGeo, vineMat, Math.max(1, vines.length));
  vines.forEach(([x, y, z, len], i) => {
    m.compose(p.set(x, y, z), q.identity(), s.set(1, len, 1));
    vineMesh.setMatrixAt(i, m);
  });
  vineMesh.count = vines.length;
  scene.add(vineMesh);

  // Canopy: leaf blobs in two layers instead of one flat slab.
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const blobMat = new THREE.MeshStandardMaterial({ color: 0x1f3a2a, roughness: 1, flatShading: true });
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, 160);
  const centre = trunks.length ? trunks.reduce((a, t) => a.add(new THREE.Vector3(...t.piece.pos)), new THREE.Vector3()).divideScalar(trunks.length) : new THREE.Vector3();
  for (let i = 0; i < 160; i += 1) {
    const a = r() * Math.PI * 2, d = r() * 45;
    m.compose(p.set(centre.x + Math.cos(a) * d, 20 + r() * 9, centre.z + Math.sin(a) * d), q.identity(),
      s.set(4 + r() * 6, 1.5 + r() * 2.5, 4 + r() * 6));
    blobs.setMatrixAt(i, m);
  }
  scene.add(blobs);
  for (const e of world.entities.values()) if (/canopy/.test(e.piece.id)) e.hideMesh = true;

  // Mist over the sinkhole.
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(300, 300),
    new THREE.MeshBasicMaterial({ color: 0x9fb3ad, transparent: true, opacity: 0.12, depthWrite: false }));
  mist.rotation.x = -Math.PI / 2;
  mist.position.set(centre.x, -14, centre.z);
  scene.add(mist);
}
