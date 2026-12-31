// Wet Crown: the water district, Divert deep. One spring can feed the Lower Ward shelter line or
// the renewal crew's trough; watering one dries the other. An upper-canopy ward scheduled for
// renewal; three approaches that combine: graft the grove path, expose the forged consent records,
// or wreck the pruning winch. Waiting out the monsoon closes the slice with local consequences.
import { shell, resident, C } from "./shell.js";

const base = shell({ id: "wet-crown", name: "Wet Crown" });

export const wetCrown = {
  id: "wet-crown",
  name: "Wet Crown",
  objective: "Get the ward through the monsoon",
  objectiveDetail: "The board says the residents chose to leave before the rains.",
  objectiveDone: "The monsoon has passed",
  objectiveDoneDetail: "",
  sky: { fog: 0x13221f, density: 0.024 },
  ...base,
  hinges: [{ piece: "wc-grove-vine", parent: "wet-crown-plaza", at: [3.5, 0.25, -33.15], axis: [1, 0, 0] }],
  pieces: [
    ...base.pieces,
    // Divert is learned here: a diverter's kit, with a little raw resin for anyone without Resin.
    { id: "wc-kit", name: "Diverter's kit", shape: "box", pos: [1.6, 0.2, -0.6], size: [0.8, 0.4, 0.5], color: C.RAIL, tags: ["nograft"],
      use: "learn", learn: { verb: "divert", prompt: "Open the diverter's kit",
        message: "Waxed tubing, a glass vial on the fork. Divert: sample a water source, then lead it into something dry (2 resin)." } },

    // The spring at the node, and the two dry beds that compete for it.
    { id: "wc-spring", name: "Spring", shape: "cylinder", pos: [0, 0.25, -28], size: [0.9, 0.5], color: C.WATER, tags: ["nograft", "water"],
      use: "water-source" },
    { id: "wc-shelter-bed", name: "Lower Ward shelter line", shape: "box", pos: [-4.6, 0.1, -31.5], size: [2.2, 0.2, 1.2], color: C.ROOT,
      tags: ["nograft"], use: "dry-bed",
      divert: { from: "wc-spring", flag: "wet-crown.shelter", excludes: "wet-crown.trough", fill: ["wc-shelter-water"], dry: [],
        message: "Water runs down the shelter line. The Lower Ward will have water through the rains. The crew's trough stays dry." } },
    { id: "wc-shelter-water", shape: "box", pos: [-4.6, 0.22, -31.5], size: [2.0, 0.04, 1.0], body: "none", color: C.WATER, tags: ["water", "dry-water"] },
    { id: "wc-trough-bed", name: "Renewal crew trough", shape: "box", pos: [4.6, 0.1, -31.5], size: [2.2, 0.2, 1.2], color: C.BRASS,
      tags: ["nograft"], use: "dry-bed",
      divert: { from: "wc-spring", flag: "wet-crown.trough", excludes: "wet-crown.shelter", fill: ["wc-trough-water"], dry: [],
        message: "Water fills the crew's trough. The renewal goes faster. The shelter line stays dry." } },
    { id: "wc-trough-water", shape: "box", pos: [4.6, 0.22, -31.5], size: [2.0, 0.04, 1.0], body: "none", color: C.WATER, tags: ["water", "dry-water"] },

    // Approach 1: the grove path. A vine hangs over the north edge; the stable grove's anchor is across the gap.
    { id: "wc-grove-vine", name: "Hanging grove vine", shape: "box", pos: [3.5, -2.95, -33.15], size: [1.2, 0.15, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 40, color: C.VINE, tags: ["living", "loose"], storyFlag: "wet-crown.grove",
      swing: { root: [3.5, 0.25, -33.15], length: 6.4, thickness: 0.15, axis: "z" } },
    { id: "wc-grove", name: "Stable grove", shape: "box", pos: [3.5, -0.25, -43], size: [8, 0.5, 8], color: C.ROOT, tags: ["deck"] },
    { id: "wc-grove-anchor", name: "Grove anchor", shape: "cylinder", pos: [5.0, 0.6, -39.4], size: [0.25, 1.2], color: C.BARK, tags: ["anchor"],
      landing: [3.5, 0.0, -39.2] },
    { id: "wc-grove-tree", name: "Old grove tree", shape: "cylinder", pos: [3.5, 6, -45], size: [1.6, 12], color: C.BARK },

    // Approach 2: the consent records. The board lists the ward's "choices"; the originals show
    // the support was cut before anyone was asked.
    { id: "wc-board", name: "Renewal board", shape: "box", pos: [-5.6, 1.4, -24.2], size: [0.15, 1.6, 2.2], color: C.PAPER, tags: ["nograft"],
      use: "read", text: "WET CROWN RENEWAL. Residents have voluntarily selected relocation before the monsoon. Choices recorded: 3 of 3." },
    { id: "wc-records", name: "Consent records", shape: "box", pos: [-4.4, 0.55, -32.4], size: [0.9, 0.5, 0.6], color: C.PAPER, tags: ["nograft"],
      use: "story", story: { flag: "wet-crown.exposed", prompt: "Pin the real records over the board",
        message: "You pin the originals over the board: the support was cut before the ward was asked. People gather to read." } },

    // Approach 3: the pruning winch. Its cable can be cut.
    { id: "wc-winch", name: "Pruning winch", shape: "box", pos: [5.2, 0.6, -24.6], size: [1.2, 1.2, 1.0], color: C.RAIL, tags: ["nograft"] },
    { id: "wc-winch-cable", name: "Winch cable", shape: "box", pos: [5.2, 2.6, -24.6], size: [0.12, 2.8, 0.12], color: C.VINE,
      tags: ["prunable", "living"], storyFlag: "wet-crown.winch" },

    // Resin: a bloom on the root way, a pod by the shelter.
    { id: "wc-bloom", name: "Resin Bloom", shape: "box", pos: [-8.2, 0.45, -16], size: [0.5, 0.9, 0.5], color: C.AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    { id: "wc-pod", name: "Resin pod", shape: "box", pos: [-5.5, 0.2, -26], size: [0.28, 0.4, 0.28], color: C.AMBER, tags: ["nograft", "pod"], use: "pod" },

    // Residents at the node. What they say depends on how Mara came in and what she's done.
    resident("wc-ines", "Ines", [-3, 0, -26], {
      civic: "You came up the crew walk? Then you've seen the board. We didn't choose anything.",
      root: "You came the root way. Good. The crew watches the walk.",
      ifFlag: { "wet-crown.exposed": "Everyone's read it now. They cut the support first, then asked." }
    }, Math.PI),
    resident("wc-tomas", "Tomas", [2.6, 0, -25.6], {
      default: "That winch takes the ward down a span at a time once the rains start.",
      ifFlag: { "wet-crown.winch": "Cable's cut. They'll need another winch, and that takes weeks." }
    }, Math.PI, 0x4a5a6a),
    resident("wc-old-sera", "Old Sera", [-2.2, 0, -31.8], {
      default: "The spring feeds the shelter line or the crew's trough. Never both. Never was.",
      ifFlag: { "wet-crown.shelter": "The shelter line's running. We can sit the rains out down there.",
                "wet-crown.trough": "You watered the crew. I hope you know what that buys." }
    }, 0, 0x5a3a4a),
    resident("wc-crew", "Renewal crewman", [1.5, 0, -8], {
      civic: "Civic walk's for crews and permits. Ward's being renewed. Voluntarily.",
      root: "Where did you come from? This walk's for crews."
    }, Math.PI, 0x8a7a4a),

    // Waiting out the monsoon.
    { id: "wc-eaves", name: "Shelter eaves", shape: "box", pos: [-1.5, 0.6, -32.4], size: [1.6, 1.2, 0.6], color: C.DECK, tags: ["nograft"],
      use: "wait", wait: { prompt: "Wait out the monsoon", flag: "wet-crown.waited",
        fallback: "The rains come. The ward is renewed on schedule. The board still says everyone chose it.",
        outcomes: [
          { if: ["wet-crown.grove"], text: "The grove path holds. Families cross to the stable grove on their own terms." },
          { if: ["wet-crown.exposed"], text: "With the records on the board, the renewal stalls. The ward argues, loudly, in the open." },
          { if: ["wet-crown.winch"], text: "Without the winch, no span comes down this season. The crew is furious; the homes stand." },
          { if: ["wet-crown.shelter"], text: "The shelter line runs all monsoon. No one in the Lower Ward goes thirsty." },
          { if: ["wet-crown.trough"], text: "The crew's trough stays full. The renewal goes faster than planned." },
          { if: ["wet-crown.winch"], unless: ["wet-crown.grove"], text: "With the winch gone and no grove path, there's no safe planned way out either." }
        ] } }
  ]
};
