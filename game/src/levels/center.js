// Calyx Center: the single-strand exception. One civic avenue from the gondola station into a ring
// around the moat. No root way: the closer to the centre, the fewer choices. The Archive stands on
// its island across the moat.
//
// The Archive, from the design doc:
//  - Long way, every verb in sequence: graft the moat span, prune the strangler seal, divert the
//    cistern so the floodgate drains, trace the hidden counterweight seam, set resin; the door lifts.
//  - Hard way, Graft alone: fuse six loose crates into a staircase and climb in through the clerestory.
// Reading the ledgers ends the run and notes how Mara got in.

const STONE = 0x6f6a5e;
const BRASS = 0xa8873f;
const DECK = 0x6b5640;
const PLANK = 0x8a6d4c;
const RAIL = 0x4a3a2b;
const BARK = 0x3b2a20;
const VINE = 0x3f5a2a;
const WATER = 0x1c4a52;
const AMBER = 0xd08a2c;
const LEAF = 0x1f3a2a;
const PAPER = 0xd9cfb4;

const PETALS = [
  { id: "firstbloom", name: "Firstbloom", pos: [-16.5, 1.4, 8] },
  { id: "wet-crown", name: "Wet Crown", pos: [-16.5, 1.4, -8] },
  { id: "fallen-petal", name: "Fallen Petal", pos: [-8, 1.4, -16.5] },
  { id: "dead-head", name: "Dead Head", pos: [8, 1.4, -16.5] },
  { id: "thornwood", name: "Thornwood", pos: [16.5, 1.4, -8] },
  { id: "strangler-ward", name: "Strangler Ward", pos: [16.5, 1.4, 8] }
];

// Six crates heaped against the Archive's south wall, roughly in steps. Light, and they shift
// under weight until they're fused.
const crate = (id, x, y, z) => ({ id, name: "Archive crate", shape: "box", pos: [x, y, z], size: [0.8, 0.8, 0.8],
  body: "dynamic", mass: 5, friction: 0.08, color: PLANK, tags: ["loose", "crate"] }); // damp, slick, light

export const center = {
  id: "center",
  name: "Calyx Center",
  objective: "Reach the Archive",
  objectiveDetail: "One avenue, one ring, one way across. The Archive stands on its island.",
  objectiveDone: "The Archive is read",
  objectiveDoneDetail: "",
  entries: {
    gondola: { pos: [0, 0.05, 40], yaw: 0 },
    // Coming back through a petal gate: just inside the ring, facing the moat.
    ...Object.fromEntries(PETALS.map(p => {
      const [x, , z] = p.pos;
      const pos = Math.abs(x) === 16.5 ? [Math.sign(x) * 14.6, 0.05, z] : [x, 0.05, Math.sign(z) * 14.6];
      const yaw = x === -16.5 ? -Math.PI / 2 : x === 16.5 ? Math.PI / 2 : Math.PI;
      return [`gate-${p.id}`, { pos, yaw }];
    }))
  },
  fallLimitY: -5,
  sky: { fog: 0x162320, density: 0.018 },
  hinges: [
    { piece: "moat-vine", parent: "ring-south", at: [0, 0.25, 11.85], axis: [1, 0, 0] }
  ],
  pieces: [
    // Gondola station and the one civic avenue.
    { id: "station", name: "Gondola station", shape: "box", pos: [0, -0.25, 40], size: [8, 0.5, 8], color: STONE, tags: ["deck"] },
    { id: "gondola", name: "Gondola", shape: "box", pos: [0, 1.2, 43.2], size: [2.4, 2.2, 1.6], color: BRASS, tags: ["nograft"],
      use: "gondola", travel: { to: "opening", entry: "gondola" } },
    { id: "avenue", name: "Civic avenue", shape: "box", pos: [0, -0.25, 26], size: [4, 0.5, 20], color: STONE, tags: ["deck"] },
    { id: "avenue-rail-w", name: "Brass rail", shape: "box", pos: [-1.95, 0.5, 26], size: [0.1, 1, 20], color: BRASS },
    { id: "avenue-rail-e", name: "Brass rail", shape: "box", pos: [1.95, 0.5, 26], size: [0.1, 1, 20], color: BRASS },
    { id: "notice", name: "Turning notice", shape: "box", pos: [-1.4, 1.3, 30], size: [0.1, 1.2, 1.6], color: PAPER, tags: ["nograft"],
      use: "read", text: "TURNING ORDER. Districts found spent will be offered renewal. Residents' choices are recorded as voluntary." },

    // Resin along the avenue: two blooms in clipped civic planters, a pod at the station, and a
    // bigger tank on a rack (+2 capacity, once per run).
    { id: "planter-w", name: "Civic planter", shape: "box", pos: [-1.3, 0.3, 21], size: [1.0, 0.6, 1.0], color: STONE },
    { id: "bloom-w", name: "Resin Bloom", shape: "box", pos: [-1.3, 1.05, 21], size: [0.5, 0.9, 0.5], color: AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    { id: "planter-e", name: "Civic planter", shape: "box", pos: [1.3, 0.3, 19], size: [1.0, 0.6, 1.0], color: STONE },
    { id: "bloom-e", name: "Resin Bloom", shape: "box", pos: [1.3, 1.05, 19], size: [0.5, 0.9, 0.5], color: AMBER, tags: ["bloom", "nograft"], use: "resin-bloom" },
    { id: "pod-station", name: "Resin pod", shape: "box", pos: [-3.2, 0.2, 38.5], size: [0.28, 0.4, 0.28], color: AMBER, tags: ["nograft", "pod"], use: "pod" },
    { id: "tank-rack", name: "Tank rack", shape: "box", pos: [3.3, 0.7, 38], size: [0.6, 1.4, 0.5], color: BRASS, tags: ["nograft"], use: "tank" },

    // The ring around the moat.
    { id: "ring-south", name: "Ring walk", shape: "box", pos: [0, -0.25, 14], size: [32, 0.5, 4], color: STONE, tags: ["deck"] },
    { id: "ring-north", name: "Ring walk", shape: "box", pos: [0, -0.25, -14], size: [32, 0.5, 4], color: STONE, tags: ["deck"] },
    { id: "ring-west", name: "Ring walk", shape: "box", pos: [-14, -0.25, 0], size: [4, 0.5, 24], color: STONE, tags: ["deck"] },
    { id: "ring-east", name: "Ring walk", shape: "box", pos: [14, -0.25, 0], size: [4, 0.5, 24], color: STONE, tags: ["deck"] },
    { id: "moat", name: "Moat", shape: "box", pos: [0, -6, 0], size: [24, 1, 24], body: "none", color: WATER, tags: ["water"] },

    // Petal gates on the ring's outer edge.
    ...PETALS.map(p => ({ id: `gate-${p.id}`, name: `${p.name} gate`, shape: "box", pos: p.pos,
      size: p.pos[0] === -16.5 || p.pos[0] === 16.5 ? [0.4, 2.8, 2.4] : [2.4, 2.8, 0.4], color: BRASS, tags: ["nograft", "gate"],
      use: "gate", travel: { to: p.id, entry: "center" } })),

    // Crossing the moat: a vine hangs from the ring's inner lip. Graft it to the island anchor.
    { id: "moat-vine", name: "Hanging moat vine", shape: "box", pos: [0, -2.95, 11.85], size: [1.4, 0.15, 6.4], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 40, color: VINE, tags: ["living", "loose"],
      swing: { root: [0, 0.25, 11.85], length: 6.4, thickness: 0.15, axis: "z" } },
    { id: "island", name: "Archive island", shape: "box", pos: [0, -0.25, 0], size: [10, 0.5, 10], color: STONE, tags: ["deck"] },
    { id: "island-anchor", name: "Island anchor", shape: "cylinder", pos: [1.4, 0.6, 4.6], size: [0.25, 1.2], color: BARK, tags: ["anchor"],
      landing: [0, 0.0, 5.45] },

    // The Archive: a sealed door on the left of the south wall; on the right, above head height,
    // the clerestory gap opens over the ledger hall.
    { id: "archive-wall-s-l", name: "Archive wall", shape: "box", pos: [-2.6, 2.5, 3.0], size: [0.8, 5, 0.4], color: STONE },
    { id: "archive-door", name: "Archive door", shape: "box", pos: [-1.1, 1.6, 3.0], size: [2.2, 3.2, 0.3], color: BRASS, tags: ["nograft", "door"],
      use: "archive-door" },
    { id: "archive-wall-s-low", name: "Archive wall", shape: "box", pos: [1.5, 1.6, 3.0], size: [3.0, 3.2, 0.4], color: STONE },
    { id: "archive-wall-s-top-l", name: "Archive wall", shape: "box", pos: [-1.4, 4.1, 3.0], size: [3.2, 1.8, 0.4], color: STONE },
    { id: "archive-wall-s-top-r", name: "Archive wall", shape: "box", pos: [2.45, 4.1, 3.0], size: [1.1, 1.8, 0.4], color: STONE },
    { id: "archive-lintel", name: "Archive lintel", shape: "box", pos: [0, 5.2, 3.0], size: [6, 0.4, 0.4], color: STONE },
    { id: "archive-wall-n", name: "Archive wall", shape: "box", pos: [0, 2.5, -3.0], size: [6, 5, 0.4], color: STONE },
    { id: "archive-wall-w", name: "Archive wall", shape: "box", pos: [-3.0, 2.5, 0], size: [0.4, 5, 6], color: STONE },
    { id: "archive-wall-e", name: "Archive wall", shape: "box", pos: [3.0, 2.5, 0], size: [0.4, 5, 6], color: STONE },
    { id: "ledgers", name: "The ledgers", shape: "box", pos: [0, 0.6, -1.8], size: [1.8, 1.2, 0.8], color: PAPER, tags: ["nograft"],
      use: "ledgers" },
    { id: "lamp-archive", shape: "box", pos: [0, 4.6, 0], size: [0.4, 0.4, 0.4], body: "none", color: AMBER, tags: ["lamp"] },

    // The long way's locks, in order. Prune and Resin work now; Divert and Trace come with their districts.
    { id: "strangler-seal", name: "Strangler seal", shape: "box", pos: [-1.1, 1.6, 3.25], size: [2.0, 2.8, 0.12], color: VINE,
      tags: ["prunable", "living", "lock"] },
    { id: "floodgate", name: "Floodgate", shape: "box", pos: [-4.2, 0.6, 2.2], size: [0.8, 1.2, 1.4], color: RAIL, tags: ["nograft", "lock"],
      use: "floodgate" },
    { id: "counterweight-seam", name: "Counterweight seam", shape: "box", pos: [4.2, 1.0, 2.2], size: [0.6, 2.0, 1.0], color: STONE,
      tags: ["nograft", "lock"], use: "seam" },

    // The hard way: six crates heaped against the south wall under the clerestory, roughly in steps
    // and badly stacked. Unfused they shift and slump under weight; fused, they're a staircase.
    crate("crate-1", 2.45, 0.4, 3.62),
    crate("crate-2", 1.62, 0.4, 3.62),
    crate("crate-3", 1.62, 1.2, 3.75),
    crate("crate-4", 0.8, 0.4, 3.62),
    crate("crate-5", 0.8, 1.2, 3.72),
    crate("crate-6", 0.9, 2.0, 3.85),

    // The forest around the centre, and lamps on the ring.
    { id: "trunk-c1", name: "Giant trunk", shape: "cylinder", pos: [-22, -10, 22], size: [2.6, 70], color: BARK },
    { id: "trunk-c2", name: "Giant trunk", shape: "cylinder", pos: [22, -10, 22], size: [2.4, 70], color: BARK },
    { id: "trunk-c3", name: "Giant trunk", shape: "cylinder", pos: [-22, -10, -22], size: [2.8, 70], color: BARK },
    { id: "trunk-c4", name: "Giant trunk", shape: "cylinder", pos: [22, -10, -22], size: [2.5, 70], color: BARK },
    { id: "canopy-c", shape: "box", pos: [0, 26, 0], size: [80, 3, 80], body: "none", color: LEAF },
    { id: "lamp-ring-1", shape: "box", pos: [-14, 2.4, 12], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },
    { id: "lamp-ring-2", shape: "box", pos: [14, 2.4, 12], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },
    { id: "lamp-ring-3", shape: "box", pos: [-14, 2.4, -12], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },
    { id: "lamp-ring-4", shape: "box", pos: [14, 2.4, -12], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },
    { id: "lamp-avenue", shape: "box", pos: [0, 2.6, 34], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },
    { id: "sinkhole-water", shape: "box", pos: [0, -42, 0], size: [200, 1, 200], body: "none", color: WATER, tags: ["water"] }
  ]
};
