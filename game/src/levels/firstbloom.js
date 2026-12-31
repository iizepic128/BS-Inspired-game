// Firstbloom: embraced the Turning, blooms first, on schedule. Pristine and grateful. Grafting is
// permitted only at brass-stamped civic anchors; the root strand has been pruned into decoration and
// hedged behind ornamental curtains that only Prune opens. Both rejoin at Firstbloom Square, where
// what people tell Mara depends on how she arrived.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "firstbloom", name: "Firstbloom Square", civicGap: [-8, -14] });

export const firstbloom = {
  id: "firstbloom",
  name: "Firstbloom",
  objective: "Reach Firstbloom Square",
  objectiveDetail: "Bloom Week. Everything here is permitted, stamped and on schedule.",
  objectiveDone: "Firstbloom Square",
  objectiveDoneDetail: "",
  sky: { fog: 0x24302a, density: 0.016 },
  rules: { permit: "stamped" },
  ...base,
  hinges: [{ piece: "fb-span", parent: "firstbloom-civic-a", at: [0, 0.25, -8.15], axis: [1, 0, 0] }],
  pieces: [
    ...base.pieces,
    // Civic strand: the span takes only at the brass-stamped anchor. The plain post beside it is refused.
    { id: "fb-span", name: "Hanging civic span", shape: "box", pos: [0, -2.95, -8.15], size: [1.6, 0.15, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 40, color: C.PLANK, tags: ["loose"],
      swing: { root: [0, 0.25, -8.15], length: 6.4, thickness: 0.15, axis: "z" } },
    { id: "fb-stamped", name: "Stamped civic anchor", shape: "cylinder", pos: [1.0, 0.6, -14.4], size: [0.25, 1.2], color: C.BRASS,
      tags: ["anchor", "stamped"], landing: [0, 0.0, -14.2] },
    { id: "fb-plain", name: "Unstamped post", shape: "cylinder", pos: [-1.0, 0.6, -14.4], size: [0.25, 1.2], color: C.BARK,
      tags: ["anchor"], landing: [0, 0.0, -14.2] },
    // Root strand: ornamental hedge curtains. Prune opens them.
    { id: "fb-hedge-1", name: "Ornamental curtain", shape: "box", pos: [-7, 1.1, -6], size: [3, 2.2, 0.15], color: 0x4f7a3a, tags: ["prunable", "living"] },
    { id: "fb-hedge-2", name: "Ornamental curtain", shape: "box", pos: [-7, 1.1, -17], size: [3, 2.2, 0.15], color: 0x4f7a3a, tags: ["prunable", "living"] },
    // Bloom Week dressing.
    ...[-5, -11, -19].map((z, i) => ({ id: `fb-pennant-${i}`, shape: "box", pos: [-1.5, 2.6, z], size: [0.05, 0.6, 0.9], body: "none", color: 0xc94a5a })),
    ...[[-4, -25], [4, -25], [-4, -31], [4, -31]].map(([x, z], i) => ({ id: `fb-planter-${i}`, name: "Clipped planter", shape: "box",
      pos: [x, 0.35, z], size: [1, 0.7, 1], color: C.STONE })),
    { id: "fb-banner", name: "Bloom Week banner", shape: "box", pos: [0, 2.6, -32.6], size: [5, 1, 0.1], color: 0xc94a5a, tags: ["nograft"],
      use: "read", text: "BLOOM WEEK. Firstbloom thanks the Turning. We chose first, and we chose gladly." },
    { id: "fb-bloom", name: "Resin Bloom", shape: "box", pos: [-4, 1.15, -31], size: [0.5, 0.9, 0.5], color: C.AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    resident("fb-perrin", "Perrin", [-1.5, 0, -27], {
      civic: "Welcome! You came the civic way, of course. Everything here is stamped.",
      root: "You came through the hedges? Those are ornamental. You're not supposed to go through them."
    }, Math.PI, 0x7a8a9a),
    resident("fb-lise", "Lise", [2, 0, -29], {
      default: "We chose first. It's easier to choose before anyone tells you what's left."
    }, -Math.PI / 2, 0x9a7a8a)
  ]
};
