// Small vector and quaternion helpers for plain {x, y, z} / {x, y, z, w} objects,
// the shapes Rapier hands back. Kept free of three.js so physics code and tests can use them.

export const IDENTITY = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
export const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const length = a => Math.hypot(a.x, a.y, a.z);
export const distance = (a, b) => length(sub(a, b));

export function qmul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
  };
}

export const qconj = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });

export function qrotate(q, v) {
  const p = qmul(qmul(q, { x: v.x, y: v.y, z: v.z, w: 0 }), qconj(q));
  return { x: p.x, y: p.y, z: p.z };
}

export function qaxis(axis, angle) {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

// Euler angles in XYZ order, matching three.js's default.
export function qeuler([x, y, z] = [0, 0, 0]) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3
  };
}

// World pose of something held at `local` on a body at `bodyPose`.
export function compose(bodyPose, local) {
  return { t: add(bodyPose.t, qrotate(bodyPose.q, local.t)), q: qmul(bodyPose.q, local.q) };
}

// The pose of `world` expressed relative to `bodyPose`.
export function relative(bodyPose, world) {
  const inv = qconj(bodyPose.q);
  return { t: qrotate(inv, sub(world.t, bodyPose.t)), q: qmul(inv, world.q) };
}

export const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const normalize = a => scale(a, 1 / (length(a) || 1));

// Quaternion for the rotation whose columns are the basis vectors bx, by, bz.
export function qbasis(bx, by, bz) {
  const m00 = bx.x, m01 = by.x, m02 = bz.x;
  const m10 = bx.y, m11 = by.y, m12 = bz.y;
  const m20 = bx.z, m21 = by.z, m22 = bz.z;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
}

// A rotation that points one of a piece's own axes ("x" or "z") along `dir`, keeping its top face up.
export function qalong(dir, axis = "x") {
  const f = normalize(dir);
  const r = normalize(cross(f, { x: 0, y: 1, z: 0 }));
  const u = cross(r, f);
  return axis === "z" ? qbasis(cross(u, f), u, f) : qbasis(f, u, cross(f, u));
}
