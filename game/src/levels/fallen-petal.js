// Fallen Petal: mid-Turning. Fresh removal paint; the civic strand is being cut as you walk it.
// Trace is taught here, at a listening stump on arrival. A ghost root span hangs over the root way's
// gap, and it knits only to an anchor that Trace reveals. The Removal Yard is the node, where the
// Turning Order and a chalked ghost map tell different stories.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "fallen-petal", name: "Removal Yard", civicGap: [-9, -15], rootGap: [-10, -16] });

export const fallenPetal = {
  id: "fallen-petal",
  name: "Fallen Petal",
  objective: "Reach the Removal Yard",
  objectiveDetail: "The civic walk has been cut. Removal paint is still wet.",
  objectiveDone: "The Removal Yard",
  objectiveDoneDetail: "",
  sky: { fog: 0x1a1f1c, density: 0.022 },
  ...base,
  hinges: [{ piece: "fp-ghost-span", parent: "fallen-petal-root-a", at: [-7, 0.25, -10.15], axis: [1, 0, 0] }],
  pieces: [
    ...base.pieces,
    { id: "fp-stump", name: "Listening stump", shape: "cylinder", pos: [-1.6, 0.35, -0.4], size: [0.5, 0.7], color: C.BARK, tags: ["nograft"],
      use: "learn", learn: { verb: "trace", prompt: "Lay the fork on the listening stump",
        message: "The stump hums through the fork. Trace (T, 1 resin): a pulse that lights what was cut: ghost strands, weak supports, planned cuts." } },
    // Removal paint on the civic strand's cut ends.
    { id: "fp-paint-a", shape: "box", pos: [0, 0.01, -8.7], size: [3, 0.02, 0.5], body: "none", color: C.PAINT },
    { id: "fp-paint-b", shape: "box", pos: [0, 0.01, -15.3], size: [3, 0.02, 0.5], body: "none", color: C.PAINT },
    { id: "fp-notice", name: "Removal notice", shape: "box", pos: [1.4, 1.2, -7.5], size: [0.1, 1.0, 1.2], color: C.PAPER, tags: ["nograft"],
      use: "read", text: "THIS STRAND IS SPENT. Residents have been offered renewal. Removal proceeds on schedule." },

    // The ghost span: it hangs over the root way's gap, and takes only on the anchor Trace reveals.
    { id: "fp-ghost-span", name: "Ghost root span", shape: "box", pos: [-7, -2.95, -10.15], size: [1.4, 0.15, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 35, color: C.VINE, tags: ["living", "loose"],
      swing: { root: [-7, 0.25, -10.15], length: 6.4, thickness: 0.15, axis: "z" } },
    { id: "fp-ghost-anchor", name: "Ghost anchor", shape: "cylinder", pos: [-5.6, 0.6, -16.4], size: [0.25, 1.2], color: C.BARK,
      tags: ["anchor"], hidden: true, traceRadius: 16, landing: [-7, 0.0, -16.2] },
    { id: "fp-weak-support", name: "Weak support", shape: "box", pos: [1.6, -1.6, -12], size: [0.3, 2.6, 0.3], color: C.STONE,
      hidden: true, body: "none" },

    // The Removal Yard.
    { id: "fp-order", name: "Turning Order", shape: "box", pos: [5.6, 1.4, -26], size: [0.15, 1.6, 2.2], color: C.PAPER, tags: ["nograft"],
      use: "read", text: "TURNING ORDER: Fallen Petal is spent. Its residents have chosen renewal. Removal of strands to proceed." },
    { id: "fp-ghost-map", name: "Chalked ghost map", shape: "box", pos: [-5.6, 1.2, -30], size: [0.15, 1.4, 2.0], color: 0x3a3a34, tags: ["nograft"],
      use: "read", text: "A chalk map over the wood: every strand the order cut, drawn back in. Someone has written: WE KNOW WHERE THEY WENT." },
    { id: "fp-bloom", name: "Resin Bloom", shape: "box", pos: [3.4, 0.45, -31.5], size: [0.5, 0.9, 0.5], color: C.AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    { id: "fp-pod", name: "Resin pod", shape: "box", pos: [-8.2, 0.2, -5], size: [0.28, 0.4, 0.28], color: C.AMBER, tags: ["nograft", "pod"], use: "pod" },
    resident("fp-ade", "Ade", [-2.5, 0, -27], {
      civic: "You tried the civic walk? They cut it this morning. Paint's not even dry.",
      root: "You found the ghost span. Most people walk right past it."
    }, Math.PI),
    resident("fp-mira", "Mira", [2.8, 0, -29.5], {
      default: "The order says we chose this. I'd like to meet whoever chose it."
    }, -Math.PI / 2, 0x4a5a6a)
  ]
};
