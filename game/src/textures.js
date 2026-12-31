// Procedural textures drawn on canvases at load: bark, planks, stone, leaves, brass. No image files.
import * as THREE from "three";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const tint = (hex, k) => {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
};

export function makeTextures() {
  const r = rng(7);
  return {
    bark: base => canvas(256, (g, n) => {
      g.fillStyle = tint(base, 1); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 140; i += 1) {
        g.strokeStyle = tint(base, 0.55 + r() * 0.7);
        g.lineWidth = 1 + r() * 4;
        const x = r() * n;
        g.beginPath(); g.moveTo(x, 0);
        g.bezierCurveTo(x + (r() - 0.5) * 30, n * 0.33, x + (r() - 0.5) * 30, n * 0.66, x + (r() - 0.5) * 20, n);
        g.stroke();
      }
    }),
    planks: base => canvas(256, (g, n) => {
      const rows = 6;
      for (let i = 0; i < rows; i += 1) {
        g.fillStyle = tint(base, 0.8 + r() * 0.35);
        g.fillRect(0, (i * n) / rows, n, n / rows);
        g.fillStyle = tint(base, 0.45);
        g.fillRect(0, (i * n) / rows, n, 2);
        for (let k = 0; k < 18; k += 1) {
          g.fillStyle = tint(base, 0.7 + r() * 0.2);
          g.fillRect(r() * n, (i * n) / rows + 4 + r() * (n / rows - 8), 20 + r() * 60, 1);
        }
        g.fillStyle = tint(base, 0.4);
        g.fillRect(r() * n, (i * n) / rows, 2, n / rows);
      }
    }),
    stone: base => canvas(256, (g, n) => {
      g.fillStyle = tint(base, 0.5); g.fillRect(0, 0, n, n);
      const rows = 5;
      for (let i = 0; i < rows; i += 1) {
        const off = (i % 2) * 26;
        for (let x = -off; x < n; x += 52) {
          g.fillStyle = tint(base, 0.8 + r() * 0.35);
          g.fillRect(x + 2, (i * n) / rows + 2, 48, n / rows - 4);
        }
      }
    }),
    leaves: base => canvas(256, (g, n) => {
      g.fillStyle = tint(base, 0.7); g.fillRect(0, 0, n, n);
      for (let i = 0; i < 400; i += 1) {
        g.fillStyle = tint(base, 0.6 + r() * 0.9);
        g.beginPath();
        g.ellipse(r() * n, r() * n, 3 + r() * 9, 2 + r() * 4, r() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    }),
    brass: base => canvas(128, (g, n) => {
      const grad = g.createLinearGradient(0, 0, n, n);
      grad.addColorStop(0, tint(base, 1.25)); grad.addColorStop(0.5, tint(base, 0.85)); grad.addColorStop(1, tint(base, 1.1));
      g.fillStyle = grad; g.fillRect(0, 0, n, n);
      for (let i = 0; i < 60; i += 1) { g.fillStyle = tint(base, 0.6); g.fillRect(r() * n, r() * n, 2, 2); }
    })
  };
}

// Which texture a greybox colour gets.
export function textureKind(piece) {
  const tags = piece.tags ?? [];
  if (tags.includes("water") || tags.includes("lamp")) return null;
  const c = piece.color ?? 0;
  if (tags.includes("living") || [0x3f5a2a, 0x4f7a3a, 0x1f3a2a, 0x5f8a3a, 0x46703a, 0x3a2a24].includes(c)) return "leaves";
  if ([0x3b2a20, 0x5a4632].includes(c)) return "bark";
  if ([0x6b5640, 0x8a6d4c, 0x4a3a2b, 0x5a3b2a].includes(c)) return "planks";
  if ([0x6f6a5e, 0x9aa3a6].includes(c)) return "stone";
  if ([0xa8873f, 0xc9d4d6].includes(c)) return "brass";
  return null;
}
