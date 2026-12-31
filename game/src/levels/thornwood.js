// Thornwood: the resistance capital, governed by the Briar Court. Every cut on the registered civic
// strand needs a writ, bought for resin at the Writ Desk (the clerk refuses anyone without Prune);
// a writ covers the cut. The unregistered root way is freer. The resistance mirrors the centre.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "thornwood", name: "Court square" });

export const thornwood = {
  id: "thornwood",
  name: "Thornwood",
  objective: "Reach the Court square",
  objectiveDetail: "The Briar Court governs here. Cuts on the civic strand are registered.",
  objectiveDone: "The Court square",
  objectiveDoneDetail: "",
  sky: { fog: 0x1d1a18, density: 0.022 },
  rules: { writs: true },
  ...base,
  pieces: [
    ...base.pieces,
    { id: "tw-desk", name: "Writ Desk", shape: "box", pos: [2.2, 0.55, -1.2], size: [1.2, 1.1, 0.7], color: C.RAIL, tags: ["nograft"], use: "writ" },
    { id: "tw-briar-civic", name: "Registered briar curtain", shape: "box", pos: [0, 1.1, -9], size: [3, 2.2, 0.15], color: 0x3a2a24,
      tags: ["prunable", "living", "registered"] },
    { id: "tw-briar-root", name: "Briar tangle", shape: "box", pos: [-7, 1.1, -12], size: [3, 2.2, 0.15], color: 0x3a2a24,
      tags: ["prunable", "living"] },
    { id: "tw-court", name: "Briar Court bench", shape: "box", pos: [0, 0.8, -32], size: [5, 1.6, 1.2], color: 0x3a2a24 },
    { id: "tw-notice", name: "Court notice", shape: "box", pos: [5.6, 1.4, -27], size: [0.15, 1.6, 2], color: C.PAPER, tags: ["nograft"],
      use: "read", text: "BY ORDER OF THE BRIAR COURT. Every cut must be registered. Unregistered cutting is a crime against the resistance." },
    { id: "tw-pod", name: "Resin pod", shape: "box", pos: [-8.2, 0.2, -20], size: [0.28, 0.4, 0.28], color: C.AMBER, tags: ["nograft", "pod"], use: "pod" },
    resident("tw-judge", "Briar judge", [0, 0, -30], {
      civic: "You bought a writ. Good. The Court keeps order, so the centre can't.",
      root: "The root way is unregistered. We tolerate it. For now."
    }, Math.PI, 0x4a2a2a),
    resident("tw-clerk", "Writ clerk", [3, 0, -1.2], {
      default: "One writ, one cut. Resin up front."
    }, -Math.PI / 2, 0x5a4a3a)
  ]
};
