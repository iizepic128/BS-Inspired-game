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
  // Walkable floors: tagged decks, plus Spark's flat static planks, stone and rock slabs (any yaw).
  const flat = e => { const pc = e.piece, rt = pc.rot ?? [0, 0, 0];
    return pc.shape === "box" && (pc.body ?? "static") === "static" && Math.abs(rt[0]) < 1e-3 && Math.abs(rt[2]) < 1e-3 &&
      ((pc.tags ?? []).includes("deck") || (pc.size[1] < 1.2 && pc.size[0] * pc.size[2] > 6 && ["planks", "rock", "stone", "moss"].includes(pc.texture))); };
  const decks = [...world.entities.values()].filter(e => flat(e) && !(e.piece.tags ?? []).includes("invisible-mesh"));

  // Ferns: arching fronds (a leaflet texture with alpha on bent strips) along each deck's long edges.
  const fernGeo = fernGeometry();
  const fernMat = new THREE.MeshStandardMaterial({ map: frondTexture(), color: 0x7aa05a, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.45 });
  const ferns = [];
  const moss = [];
  for (const d of decks) {
    const [x, y, z] = d.piece.pos, [w, h, dd] = d.piece.size;
    const top = y + h / 2, yaw = d.piece.rot?.[1] ?? 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const place = (lx, lz) => [x + lx * cy + lz * sy, z - lx * sy + lz * cy];
    const count = Math.round((w + dd) * 1.1);
    for (let i = 0; i < count; i += 1) {
      const alongX = r() < w / (w + dd);
      const side = r() < 0.5 ? -1 : 1;
      const lx = alongX ? (r() - 0.5) * w * 0.95 : side * (w / 2 - 0.2);
      const lz = alongX ? side * (dd / 2 - 0.2) : (r() - 0.5) * dd * 0.95;
      const [px, pz] = place(lx, lz);
      ferns.push([px, top, pz, 0.7 + r() * 1.0, r() * Math.PI]);
    }
    for (let i = 0; i < Math.round(w * dd * 0.04); i += 1) {
      const [px, pz] = place((r() - 0.5) * w * 0.9, (r() - 0.5) * dd * 0.9);
      moss.push([px, top, pz, 0.3 + r() * 0.5]);
    }
  }
  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, Math.max(1, ferns.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  ferns.forEach(([x, y, z, k, a], i) => {
    q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, a, (r() - 0.5) * 0.4));
    m.compose(p.set(x, y, z), q, s.set(k, k, k));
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
  const trunks = level.dressVines === false ? [] : [...world.entities.values()].filter(e => /trunk/.test(e.piece.id) && e.piece.shape === "cylinder");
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

  // Crowns: leaf clusters on the tops of the tall trunks, so the sky shows between trees as in Spark.
  const tall = [...world.entities.values()].filter(e => /trunk|tree/i.test(`${e.piece.id} ${e.piece.spark ?? ""}`) && e.piece.shape === "cylinder" &&
    !(e.piece.rot ?? []).some(v => Math.abs(v) > 0.05) && e.piece.pos[1] + e.piece.size[1] / 2 > 16 && !holdsDeck(e));
  // A trunk that ends under a floor holds that floor up: no crown, or the leaves come through the planks.
  function holdsDeck(t) {
    const [x, y, z] = t.piece.pos, top = y + t.piece.size[1] / 2, reach = t.piece.size[0] + 2.5;
    return [...world.entities.values()].some(e => e !== t && e.piece.shape === "box" && (e.piece.body ?? "static") === "static" && e.piece.size[1] < 1.2 && e.piece.pos[1] > top - 2 && e.piece.pos[1] < top + 4 &&
      Math.hypot(e.piece.pos[0] - x, e.piece.pos[2] - z) < Math.min(e.piece.size[0], e.piece.size[2]) / 2 + 0.5);
  }
  const blobGeo = new THREE.IcosahedronGeometry(1, 2);
  const blobMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const crowns = [];
  for (const t of tall) {
    const [x, y, z] = t.piece.pos, rad = t.piece.size[0], top = y + t.piece.size[1] / 2;
    const n = Math.round(6 + rad * 3);
    for (let i = 0; i < n; i += 1) {
      const a = r() * Math.PI * 2, d = rad * (0.4 + r() * 2.2) * Math.min(1, 3 / rad + 0.4), k = Math.min(rad * (1.1 + r() * 1.3) + 1.5, 9);
      crowns.push([x + Math.cos(a) * d, top + k * 0.35 + r() * k * 0.5, z + Math.sin(a) * d, k]);
    }
  }
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, crowns.length));
  const leaf = new THREE.Color();
  crowns.forEach(([x, y, z, k], i) => {
    m.compose(p.set(x, y, z), q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), s.set(k * (0.9 + r() * 0.4), k * (0.45 + r() * 0.25), k * (0.9 + r() * 0.4)));
    blobs.setMatrixAt(i, m);
    blobs.setColorAt(i, leaf.setHSL(0.27 + r() * 0.06, 0.35 + r() * 0.15, 0.17 + r() * 0.1));
  });
  blobs.count = crowns.length;
  blobs.castShadow = true;
  scene.add(blobs);
  const centre = tall.length ? tall.reduce((acc, t) => acc.add(new THREE.Vector3(...t.piece.pos)), new THREE.Vector3()).divideScalar(tall.length) : new THREE.Vector3();
  for (const e of world.entities.values()) if (/canopy/.test(e.piece.id)) e.hideMesh = true;

  // Mist over the sinkhole.
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(300, 300),
    new THREE.MeshBasicMaterial({ color: 0x9fb3ad, transparent: true, opacity: 0.12, depthWrite: false }));
  mist.rotation.x = -Math.PI / 2;
  mist.position.set(centre.x, -14, centre.z);
  scene.add(mist);
}

// A fern: seven fronds, each a strip that arches out and droops, around a short crown.
function fernGeometry() {
  const geos = [];
  const fronds = 7;
  for (let i = 0; i < fronds; i += 1) {
    const g = new THREE.PlaneGeometry(0.22, 0.9, 1, 8);
    g.translate(0, 0.45, 0);
    const pos = g.attributes.position;
    for (let v = 0; v < pos.count; v += 1) {
      const t = pos.getY(v) / 0.9;                     // 0 at the crown, 1 at the tip
      const out = t * 0.75, up = Math.sin(t * Math.PI * 0.62) * 0.55 - t * t * 0.25;
      pos.setXYZ(v, pos.getX(v) * (1 - t * 0.55), up, out);
    }
    g.computeVertexNormals();
    g.rotateY((i / fronds) * Math.PI * 2 + (i % 2) * 0.3);
    geos.push(g);
  }
  const merged = new THREE.BufferGeometry();
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const P = new Float32Array(count * 3), N = new Float32Array(count * 3), U = new Float32Array(count * 2);
  const idx = [];
  let off = 0;
  for (const g of geos) {
    P.set(g.attributes.position.array, off * 3); N.set(g.attributes.normal.array, off * 3); U.set(g.attributes.uv.array, off * 2);
    for (const i of g.index.array) idx.push(i + off);
    off += g.attributes.position.count;
  }
  merged.setAttribute("position", new THREE.BufferAttribute(P, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(U, 2));
  merged.setIndex(idx);
  return merged;
}

// One frond drawn on a canvas: a rib and paired leaflets that shorten toward the tip; clear elsewhere.
function frondTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 512;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 128, 512);
  g.strokeStyle = "#5d7a3a"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(64, 512); g.lineTo(64, 8); g.stroke();
  for (let y = 500; y > 16; y -= 14) {
    const t = 1 - y / 512, len = 58 * (1 - t * 0.75);
    for (const side of [-1, 1]) {
      g.fillStyle = `hsl(${95 + Math.random() * 12}, ${40 + Math.random() * 15}%, ${26 + Math.random() * 12}%)`;
      g.beginPath();
      g.moveTo(64, y);
      g.quadraticCurveTo(64 + side * len * 0.6, y - 10, 64 + side * len, y - 16);
      g.quadraticCurveTo(64 + side * len * 0.5, y - 2, 64, y - 6);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
