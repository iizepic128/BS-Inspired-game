// Strangler Ward: the market, Prune deep. At least one strangler is load-bearing: cutting it brings
// a stall down. Three ways to the Ward Ledger house: prune through the strangler curtain on the root
// way, draw the guard off the crew causeway with the signal mirror, or drain the cistern with Divert.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "strangler-ward", name: "Ward Ledger" });

export const stranglerWard = {
  id: "strangler-ward",
  name: "Strangler Ward",
  objective: "Reach the Ward Ledger",
  objectiveDetail: "Three ways in: through the growth, past the guard, or under the water.",
  objectiveDone: "The Ward Ledger",
  objectiveDoneDetail: "",
  sky: { fog: 0x1b201a, density: 0.023 },
  ...base,
  pieces: [
    ...base.pieces,
    // Root way: a strangler curtain. Prune it.
    { id: "sw-curtain", name: "Strangler curtain", shape: "box", pos: [-7, 1.1, -8], size: [3, 2.2, 0.15], color: C.VINE, tags: ["prunable", "living"] },
    // Civic causeway: the crew guard holds it. The signal mirror on the arrival deck draws them off.
    resident("sw-guard", "Causeway guard", [0, 0, -12], {
      default: "Crew causeway. Permits only. Turn around.",
      civic: "Crew causeway. Permits only. Turn around."
    }, 0, 0x8a7a4a),
    { id: "sw-guard-block", shape: "box", pos: [0, 1, -12], size: [3, 2, 0.6], body: "static", tags: ["invisible"] },
    { id: "sw-mirror", name: "Signal mirror", shape: "box", pos: [2.4, 1.0, -1.2], size: [0.1, 1.2, 0.9], color: 0xc9d4d6, tags: ["nograft"],
      use: "mirror", mirror: { flag: "strangler-ward.guard", moves: ["sw-guard", "sw-guard-block"] } },
    // Cistern way: east walk, flooded. Sample the cistern, lead it into the dry channel, and it drains.
    { id: "sw-east-link", name: "Cistern walk", shape: "box", pos: [4.25, -0.25, -1.5], size: [2.6, 0.5, 2.4], color: C.STONE, tags: ["deck"] },
    { id: "sw-east-walk", name: "Cistern walk", shape: "box", pos: [7, -0.25, -11.6], size: [3, 0.5, 23.8], color: C.STONE, tags: ["deck"] },
    { id: "sw-cistern-water", shape: "box", pos: [7, 0.6, -12], size: [3, 1.2, 4], body: "none", color: C.WATER, tags: ["water"] },
    { id: "sw-cistern-block", shape: "box", pos: [7, 1.2, -10], size: [3, 2.4, 0.2], body: "static", tags: ["invisible"] },
    { id: "sw-cistern", name: "Cistern", shape: "cylinder", pos: [8.9, 0.5, -6], size: [0.6, 1.0], color: C.STONE, tags: ["nograft"], use: "water-source" },
    { id: "sw-channel", name: "Dry channel", shape: "box", pos: [5.4, 0.1, -6], size: [0.6, 0.2, 2.4], color: C.ROOT, tags: ["nograft"], use: "dry-bed",
      divert: { from: "sw-cistern", flag: "strangler-ward.cistern", remove: ["sw-cistern-block", "sw-cistern-water"], fill: ["sw-channel-water"], dry: ["sw-cistern-water"],
        message: "The cistern runs off down the channel. The flooded stretch of the walk drains." } },
    { id: "sw-channel-water", shape: "box", pos: [5.4, 0.22, -6], size: [0.5, 0.04, 2.3], body: "none", color: C.WATER, tags: ["water", "dry-water"] },
    // The market node: the load-bearing strangler holds up a stall's roof.
    { id: "sw-stall-post", name: "Stall post", shape: "box", pos: [4.6, 1.1, -31.4], size: [0.2, 2.2, 0.2], color: C.RAIL },
    { id: "sw-stall-roof", name: "Stall roof", shape: "box", pos: [3.8, 2.35, -31.4], size: [2.2, 0.15, 1.6], color: C.PLANK, body: "static", mass: 30 },
    { id: "sw-strangler", name: "Load-bearing strangler", shape: "box", pos: [2.8, 1.1, -31.4], size: [0.3, 2.2, 0.3], color: C.VINE,
      tags: ["prunable", "living"], holds: ["sw-stall-roof"], storyFlag: "strangler-ward.stall" },
    { id: "sw-ledger-house", name: "Ward Ledger", shape: "box", pos: [-3.5, 1.5, -32], size: [4, 3, 1.4], color: C.STONE },
    { id: "sw-ledger", name: "Ward ledger", shape: "box", pos: [-3.5, 0.6, -30.9], size: [1.2, 0.6, 0.6], color: C.PAPER, tags: ["nograft"],
      use: "read", text: "WARD LEDGER. Stalls renewed this season: 14. Stallholders consenting: 14. Several entries are in the same hand." },
    { id: "sw-bloom", name: "Resin Bloom", shape: "box", pos: [-8.2, 0.45, -18], size: [0.5, 0.9, 0.5], color: C.AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    { id: "sw-pod", name: "Resin pod", shape: "box", pos: [8.2, 0.2, -20], size: [0.28, 0.4, 0.28], color: C.AMBER, tags: ["nograft", "pod"], use: "pod" },
    resident("sw-weaver", "Weaver", [-1.5, 0, -27], {
      civic: "Past the guard? Then someone flashed the mirror. Good.",
      root: "You cut through the stranglers. Careful which ones. Some hold up roofs.",
      ifFlag: { "strangler-ward.stall": "You cut the one holding Dov's stall. It's down. He's not happy." }
    }, Math.PI, 0x5a3a4a),
    resident("sw-dov", "Dov", [4.2, 0, -28.6], {
      default: "This stall's held up by the strangler. Cut it and the roof comes down.",
      ifFlag: { "strangler-ward.stall": "My roof. My whole roof." }
    }, Math.PI)
  ]
};
