// The common frame of a petal district: the arrival deck by the gate back to Calyx Center, the
// civic strand (built, permitted, watched) and the root strand (grown, unofficial, graftable)
// rejoining at the district's node. Each petal adds its own pieces on top.
//
//   arrival deck  z  -3..3   (gate at z = 3.4)
//   civic strand  x  -1.5..1.5, z -21..-3        root strand  x -8.5..-5.5, z -23..-3
//   node plaza    x  -6..6,     z -33..-23

export const C = {
  STONE: 0x6f6a5e, BRASS: 0xa8873f, DECK: 0x6b5640, PLANK: 0x8a6d4c, RAIL: 0x4a3a2b, BARK: 0x3b2a20,
  VINE: 0x3f5a2a, ROOT: 0x5a4632, WATER: 0x1c4a52, AMBER: 0xd08a2c, LEAF: 0x1f3a2a, PAPER: 0xd9cfb4,
  PAINT: 0xb3412e, CLOTH: 0x6b4f3a
};

export function shell({ id, name, civicGap = null, rootGap = null, civic: hasCivic = true }) {
  const civic = [];
  // The civic walkway, optionally with a cut in it (z1..z2 missing).
  const civicSpan = (z1, z2) => ({ shape: "box", pos: [0, -0.25, (z1 + z2) / 2], size: [3, 0.5, z1 - z2], color: C.STONE, tags: ["deck"] });
  if (!hasCivic) {
    // No civic strand at all (Dead Head refused the Turning and was cut off).
  } else if (civicGap) {
    civic.push({ id: `${id}-civic-a`, name: "Civic walk", ...civicSpan(-3, civicGap[0]) });
    civic.push({ id: `${id}-civic-b`, name: "Civic walk", ...civicSpan(civicGap[1], -21) });
  } else {
    civic.push({ id: `${id}-civic`, name: "Civic walk", ...civicSpan(-3, -21) });
  }
  const root = [];
  const rootSpan = (z1, z2) => ({ shape: "box", pos: [-7, -0.25, (z1 + z2) / 2], size: [3, 0.5, z1 - z2], color: C.ROOT, tags: ["deck"] });
  if (rootGap) {
    root.push({ id: `${id}-root-a`, name: "Root way", ...rootSpan(0.3, rootGap[0]) });
    root.push({ id: `${id}-root-b`, name: "Root way", ...rootSpan(rootGap[1], -23.5) });
  } else {
    root.push({ id: `${id}-root`, name: "Root way", ...rootSpan(0.3, -23.5) });
  }

  return {
    entries: { center: { pos: [0, 0.05, 1.5], yaw: 0 } },
    fallLimitY: -18,
    pieces: [
      { id: `${id}-arrival`, name: "Arrival deck", shape: "box", pos: [0, -0.25, 0], size: [6, 0.5, 6], color: C.STONE, tags: ["deck"] },
      { id: `${id}-to-root`, name: "Root way", shape: "box", pos: [-4.25, -0.25, -1.5], size: [2.6, 0.5, 2.4], color: C.ROOT, tags: ["deck"] },
      { id: `${id}-gate`, name: "Gate to Calyx Center", shape: "box", pos: [0, 1.4, 3.2], size: [2.4, 2.8, 0.4], color: C.BRASS,
        tags: ["nograft", "gate"], use: "gate", travel: { to: "center", entry: `gate-${id}` } },
      ...civic,
      ...(hasCivic ? [{ id: `${id}-civic-rail-e`, name: "Brass rail", shape: "box", pos: [1.45, 0.5, -12], size: [0.1, 1, 18], color: C.BRASS }] : []),
      ...root,
      { id: `${id}-plaza`, name: `${name} node`, shape: "box", pos: [0, -0.25, -28], size: [12, 0.5, 10], color: C.DECK, tags: ["deck"] },
      // Which strand Mara walks (invisible zones; residents at the node speak to it).
      ...(hasCivic ? [{ id: `${id}-zone-civic`, shape: "box", pos: [0, 1, -12], size: [3, 2.4, 18], body: "none", zone: "civic" }] : []),
      { id: `${id}-zone-root`, shape: "box", pos: [-7, 1, -12], size: [3, 2.4, 22], body: "none", zone: "root" },
      // Forest.
      { id: `${id}-trunk-1`, name: "Giant trunk", shape: "cylinder", pos: [-13, -10, -10], size: [2.4, 70], color: C.BARK },
      { id: `${id}-trunk-2`, name: "Giant trunk", shape: "cylinder", pos: [8, -10, -14], size: [2.2, 70], color: C.BARK },
      { id: `${id}-trunk-3`, name: "Giant trunk", shape: "cylinder", pos: [-9, -10, -38], size: [2.6, 70], color: C.BARK },
      { id: `${id}-trunk-4`, name: "Giant trunk", shape: "cylinder", pos: [10, -10, -36], size: [2.3, 70], color: C.BARK },
      { id: `${id}-canopy`, shape: "box", pos: [0, 24, -16], size: [70, 3, 70], body: "none", color: C.LEAF },
      { id: `${id}-lamp-1`, shape: "box", pos: [1.2, 2.4, -6], size: [0.35, 0.35, 0.35], body: "none", color: C.AMBER, tags: ["lamp"] },
      { id: `${id}-lamp-2`, shape: "box", pos: [0, 3, -28], size: [0.4, 0.4, 0.4], body: "none", color: C.AMBER, tags: ["lamp"] },
      { id: `${id}-lamp-3`, shape: "box", pos: [-7, 1.8, -14], size: [0.3, 0.3, 0.3], body: "none", color: C.AMBER, tags: ["lamp"] },
      { id: `${id}-sinkhole`, shape: "box", pos: [0, -42, -16], size: [200, 1, 200], body: "none", color: C.WATER, tags: ["water"] }
    ]
  };
}

export const resident = (id, name, pos, lines, facing = 0, color = C.CLOTH) => ({
  id, name, shape: "box", pos: [pos[0], pos[1] + 0.85, pos[2]], size: [0.6, 1.7, 0.6], color, facing,
  tags: ["resident", "nograft"], use: "talk", lines
});

export const lamp = (id, pos) => ({ id, shape: "box", pos, size: [0.35, 0.35, 0.35], body: "none", color: C.AMBER, tags: ["lamp"] });
