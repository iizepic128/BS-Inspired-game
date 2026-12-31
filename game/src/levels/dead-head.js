// Dead Head: refused the Turning and was cut off. Root strand only, free and starving. In by grafting
// a root span across the withdrawn bridge. A fallen trunk across the root way drops if you trust it
// unfused; fused, it holds. The Last Garden teaches Drain: draw health from living plants, which
// brown for good.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "dead-head", name: "Last Garden", civic: false, rootGap: [-1.6, -8.0] });

export const deadHead = {
  id: "dead-head",
  name: "Dead Head",
  objective: "Reach the Last Garden",
  objectiveDetail: "The bridge has been withdrawn. Dead Head refused to be cut.",
  objectiveDone: "The Last Garden",
  objectiveDoneDetail: "",
  sky: { fog: 0x161a14, density: 0.026 },
  ...base,
  hinges: [{ piece: "dh-root-span", parent: "dead-head-root-a", at: [-7, 0.25, -1.75], axis: [1, 0, 0] }],
  pieces: [
    ...base.pieces.filter(p => !p.id.endsWith("-to-root") && p.id !== "dead-head-root-b"),
    // The root way beyond the anchor, with a break that only the fallen trunk spans.
    { id: "dh-root-b1", name: "Root way", shape: "box", pos: [-7, -0.25, -11], size: [3, 0.5, 6], color: C.ROOT, tags: ["deck"] },
    { id: "dh-root-b2", name: "Root way", shape: "box", pos: [-7, -0.25, -21.25], size: [3, 0.5, 4.5], color: C.ROOT, tags: ["deck"] },
    // The arrival deck reaches straight onto the root way here: there is no civic strand.
    { id: "dh-link", name: "Root way", shape: "box", pos: [-4.25, -0.25, -0.6], size: [2.6, 0.5, 1.8], color: C.ROOT, tags: ["deck"] },
    { id: "dh-withdrawn", name: "Withdrawn bridge stub", shape: "box", pos: [0, -0.1, -3.6], size: [3, 0.2, 1.2], rot: [0.3, 0, 0], color: C.STONE },
    { id: "dh-root-span", name: "Hanging root span", shape: "box", pos: [-7, -2.95, -1.75], size: [1.4, 0.15, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 40, color: C.VINE, tags: ["living", "loose"],
      swing: { root: [-7, 0.25, -1.75], length: 6.4, thickness: 0.15, axis: "z" } },
    { id: "dh-anchor", name: "Root anchor", shape: "cylinder", pos: [-5.7, 0.6, -8.3], size: [0.25, 1.2], color: C.BARK, tags: ["anchor"],
      landing: [-7, 0.0, -8.15] },
    // The precarious trunk: across a break in the root way. Trust it unfused and it rolls out.
    { id: "dh-trunk", name: "Fallen trunk", shape: "cylinder", pos: [-7, 0.42, -16.5], size: [0.42, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 60, color: C.BARK, tags: ["loose", "living"], precarious: true },
    // The Last Garden.
    { id: "dh-lesson", name: "Last Garden's old gardener", shape: "box", pos: [-3.2, 0.6, -31.6], size: [0.8, 1.2, 0.8], color: C.ROOT, tags: ["nograft"],
      use: "learn", learn: { verb: "drain", prompt: "Kneel where the gardener shows you",
        message: "Drain: F on a living plant draws its sap into you (+35 from sap plants, +25 from other growth). What you drain browns for good." } },
    ...[[-1, -29.5, true], [1.5, -30.5, true], [3.5, -27.5, false], [-4.5, -26, false], [4.6, -31.8, true]].map(([x, z, rich], i) => ({
      id: `dh-plant-${i + 1}`, name: rich ? "Sap plant" : "Garden growth", shape: "box", pos: [x, 0.4, z], size: [0.7, 0.8, 0.7],
      color: rich ? 0x5f8a3a : 0x46703a, tags: ["sap", "nograft"], sapRich: rich })),
    resident("dh-ro", "Ro", [0, 0, -26], {
      root: "You came the root way. It's the only way. They withdrew the bridge.",
      default: "We refused. So they cut us loose. We're free. We're hungry."
    }, Math.PI, 0x4a4a3a),
    resident("dh-hen", "Hen", [-2, 0, -29], {
      default: "Drain what you need. Not everything. It doesn't grow back."
    }, Math.PI, 0x3a4a3a)
  ]
};
