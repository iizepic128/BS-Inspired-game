// Test fixture: the first greybox opening, kept for the mechanic checks (crates, resin, pods, prune). The crash deck, the two ways toward the Rain Mast, and the mast itself.
// Greybox only. Every piece is plain data so the same level builds physics (src/world.js)
// and visuals (src/view.js), and can be checked in tests without a browser.
//
// Units are metres. +y is up. The Rain Mast lies to the north-east of the crash deck.
//
// Piece fields:
//   id        unique name, used by tests and later by grafting
//   shape     "box" | "cylinder"
//   pos       [x, y, z] centre
//   size      box: [w, h, d]; cylinder: [radius, height]
//   rot       optional [x, y, z] Euler angles in radians
//   body      "static" (default) | "dynamic" | "none" (visual only, no collider)
//   mass      dynamic only, kg
//   color     hex colour for the greybox material
//   name      what the fork's prompt calls it
//   tags      free labels: "deck" is firm footing, "anchor" takes a vine graft, "living" is growth,
//             "invisible" is a blocker the fork ignores and the view doesn't draw
//   swing     hanging spans: where it hangs from and how long it is. Grafted to an anchor, it
//             swings out to that anchor and holds. axis says which of its own axes runs along it.
//   settle    hanging pieces that lock into one place when grafted to one of `onto`
//   landing   anchors only: where a span grafted to it comes to rest
//   use       something E uses instead of grafting: "resin-bloom", "pod", "tool-roll", "sluice", "mast", "gondola"

const BARK = 0x3b2a20;
const DECK = 0x6b5640;
const PLANK = 0x8a6d4c;
const RAIL = 0x4a3a2b;
const METAL = 0x9aa3a6;
const SCORCH = 0x2a2522;
const LEAF = 0x1f3a2a;
const WATER = 0x1c4a52;
const AMBER = 0xd08a2c;
const VINE = 0x3f5a2a;

export const greybox = {
  id: "opening",
  name: "Crash Deck",
  objective: "Reach the Rain Mast",
  objectiveDetail: "The span east is broken. Water fills the rootworks below.",
  objectiveDone: "The Rain Mast answers",
  objectiveDoneDetail: "A gondola line hums toward Calyx Center.",
  spawn: { pos: [-4.5, 0.05, 3.5], yaw: -0.9 },
  entries: {
    start: { pos: [-4.5, 0.05, 3.5], yaw: -0.9 },
    gondola: { pos: [23.6, 4.55, -14.2], yaw: Math.PI / 2 }
  },
  fallLimitY: -20,
  // Hanging growth swings from a point on a fixed piece until it's grafted.
  hinges: [
    { piece: "vine-span", parent: "crash-deck", at: [8.15, 0.25, -1.5], axis: [0, 0, 1] },
    { piece: "lift-segment", parent: "mast-ledge-2", at: [22.5, 2.9, -7.92], axis: [1, 0, 0] },
    { piece: "bridge-plank", parent: "mast-ledge-2", at: [22.5, 3.95, -11.1], axis: [1, 0, 0] }
  ],
  pieces: [
    // --- Crash deck -------------------------------------------------------
    { id: "crash-deck", name: "Crash deck", shape: "box", pos: [0, -0.25, 0], size: [16, 0.5, 12], color: DECK, tags: ["deck"] },
    { id: "rail-west", name: "Rail", shape: "box", pos: [-7.95, 0.5, 0], size: [0.1, 1, 12], color: RAIL },
    { id: "rail-south-a", name: "Rail", shape: "box", pos: [-2.5, 0.5, 5.95], size: [11, 1, 0.1], color: RAIL },
    { id: "rail-north", name: "Rail", shape: "box", pos: [-1, 0.5, -5.95], size: [14, 1, 0.1], color: RAIL },

    // The wreck: torn fuselage pitched into the deck, a snapped wing, scorch.
    { id: "wreck-fuselage", name: "Wrecked fuselage", shape: "box", pos: [-2.6, 1.0, -2.4], size: [2.2, 2.0, 7.0], rot: [0.18, 0.55, 0.22], color: METAL },
    { id: "wreck-cowling", name: "Torn cowling", shape: "box", pos: [0.8, 0.45, -4.4], size: [1.4, 0.9, 1.2], rot: [0.3, 1.1, 0.4], color: METAL },
    { id: "wreck-wing", name: "Snapped wing", shape: "box", pos: [-5.6, 0.25, -0.6], size: [5.5, 0.18, 1.6], rot: [0.05, -0.35, -0.12], color: METAL },
    { id: "wreck-scorch", shape: "box", pos: [-2.2, 0.005, -1.6], size: [5, 0.01, 4], body: "none", color: SCORCH },

    // Loose things a graftwright could use. They fall, tumble and get pushed around.
    { id: "crate-a", name: "Crate", shape: "box", pos: [2.5, 0.4, 2.0], size: [0.8, 0.8, 0.8], body: "dynamic", mass: 25, color: PLANK, tags: ["loose"] },
    { id: "crate-b", name: "Crate", shape: "box", pos: [3.3, 0.4, 2.4], size: [0.8, 0.8, 0.8], body: "dynamic", mass: 25, color: PLANK, tags: ["loose"] },
    { id: "plank-a", name: "Loose plank", shape: "box", pos: [4.5, 0.1, -2.5], size: [0.5, 0.12, 3.2], body: "dynamic", mass: 12, color: PLANK, tags: ["loose"] },
    // The dead graftwright's tool roll: Prune. And resin pods: eat one or store it, never both.
    { id: "tool-roll", name: "Graftwright's tool roll", shape: "box", pos: [-0.6, 0.08, 1.2], size: [0.9, 0.16, 0.35], rot: [0, 0.4, 0],
      color: 0x5a3b2a, tags: ["nograft"], use: "tool-roll" },
    { id: "pod-crash", name: "Resin pod", shape: "box", pos: [-6.6, 0.2, 4.6], size: [0.28, 0.4, 0.28], color: AMBER,
      tags: ["nograft", "pod"], use: "pod" },
    { id: "pod-terrace", name: "Resin pod", shape: "box", pos: [16.2, 0.7, 1.2], size: [0.28, 0.4, 0.28], color: AMBER,
      tags: ["nograft", "pod"], use: "pod" },
    { id: "lamp-post-wreck", name: "Lamp post", shape: "box", pos: [1.5, 1.2, 4.8], size: [0.12, 2.4, 0.12], color: RAIL },
    { id: "lamp-wreck", shape: "box", pos: [1.5, 2.45, 4.8], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },

    // --- Upper route: the broken span to the east --------------------------
    // The crash deck stops at x = 8; the outer terrace starts at x = 14. A six-metre drop
    // to the sinkhole.
    { id: "anchor-west", name: "West vine anchor", shape: "cylinder", pos: [7.6, 0.6, -2.4], size: [0.25, 1.2], color: BARK, tags: ["anchor"] },
    // A living vine span grows from the deck's edge and hangs slack into the gap. Graft it to the
    // east anchor and it pulls taut and holds: the upper route.
    { id: "vine-span", name: "Hanging vine span", shape: "box", pos: [8.15, -2.95, -1.5], size: [6.4, 0.15, 1.2], rot: [0, 0, -Math.PI / 2],
      body: "dynamic", mass: 40, color: VINE, tags: ["living", "loose"],
      swing: { root: [8.15, 0.25, -1.5], rootAnchor: "anchor-west", length: 6.4, thickness: 0.15, axis: "x" } },
    { id: "outer-terrace", name: "Outer terrace", shape: "box", pos: [19, 0.25, -3], size: [10, 0.5, 10], color: DECK, tags: ["deck"] },
    { id: "anchor-east", name: "East vine anchor", shape: "cylinder", pos: [14.4, 1.1, -2.4], size: [0.25, 1.2], color: BARK, tags: ["anchor"],
      landing: [14.05, 0.5, -1.5] },

    // --- Rootworks route: down the ramp, across the flooded channel ---------
    { id: "rootworks-ramp", name: "Plank ramp", shape: "box", pos: [5.5, -2.4, 10.3], size: [3, 0.4, 10.5], rot: [0.5, 0, 0], color: PLANK, tags: ["deck"] },
    { id: "rootworks-deck", name: "Rootworks deck", shape: "box", pos: [6, -5.25, 18.5], size: [10, 0.5, 8], color: DECK, tags: ["deck"] },
    // Flooded channel between the rootworks deck and the climb back up. Drains later.
    { id: "flood-channel-floor", name: "Channel floor", shape: "box", pos: [13.5, -5.25, 18.5], size: [5, 0.5, 8], color: DECK, tags: ["deck"] },
    { id: "flood-water", shape: "box", pos: [13.5, -3.9, 18.5], size: [5, 2.2, 8], body: "none", color: WATER, tags: ["water"] },
    { id: "flood-barrier", shape: "box", pos: [11.2, -3.5, 18.5], size: [0.2, 4, 8], body: "static", color: WATER, tags: ["invisible", "flood"] },
    { id: "rootworks-far", name: "Rootworks deck", shape: "box", pos: [19, -5.25, 15], size: [6, 0.5, 14], color: DECK, tags: ["deck"] },
    // A curtain of strangler growth hides a nook with a pod. Prune clears it.
    { id: "curtain-nook", name: "Strangler curtain", shape: "box", pos: [19, -4.0, 19.0], size: [6, 2.0, 0.12], color: VINE,
      tags: ["prunable", "living"] },
    { id: "pod-nook", name: "Resin pod", shape: "box", pos: [20.5, -4.8, 21.0], size: [0.28, 0.4, 0.28], color: AMBER,
      tags: ["nograft", "pod"], use: "pod" },
    { id: "rootworks-climb", name: "Plank climb", shape: "box", pos: [19, -2.3, 5.6], size: [3, 0.4, 9.5], rot: [0.62, 0, 0], color: PLANK, tags: ["deck"] },
    // Resin Bloom on the rootworks deck: harvest it to learn Resin. Blooms don't grow back.
    { id: "resin-bloom", name: "Resin Bloom", shape: "box", pos: [3.2, -4.55, 20.5], size: [0.5, 0.9, 0.5], color: AMBER,
      tags: ["bloom", "nograft"], use: "resin-bloom" },
    // The sluice with the split gasket. Sealing it with resin drains the channel.
    { id: "sluice", name: "Rootworks sluice", shape: "box", pos: [10.4, -4.3, 15.6], size: [0.9, 1.4, 0.6], color: RAIL,
      tags: ["nograft"], use: "sluice", drains: { barrier: "flood-barrier", water: "flood-water" } },
    { id: "lamp-rootworks", shape: "box", pos: [3, -4.0, 21.5], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },

    // --- Rain Mast climb: three graft beats, no markers ---------------------
    // 1. Loose step: push the crate to the first ledge and fuse it so it holds.
    { id: "mast-step", name: "Loose step", shape: "box", pos: [19, 0.9, -3], size: [0.8, 0.8, 0.8], body: "dynamic", mass: 30,
      color: PLANK, tags: ["loose"] },
    { id: "mast-ledge-1", name: "Mast footing", shape: "box", pos: [22.5, 1.3, -5.5], size: [3, 1.6, 3], color: RAIL, tags: ["deck"] },
    // 2. Broken lift: the lift segment hangs from its back edge. Graft it to a rail and it locks level.
    { id: "lift-rail-a", name: "Lift rail", shape: "box", pos: [21.5, 2.9, -7.95], size: [0.12, 4.0, 0.12], color: METAL, tags: ["rail"] },
    { id: "lift-rail-b", name: "Lift rail", shape: "box", pos: [23.5, 2.9, -7.95], size: [0.12, 4.0, 0.12], color: METAL, tags: ["rail"] },
    { id: "lift-segment", name: "Broken lift segment", shape: "box", pos: [22.5, 2.3, -7.92], size: [1.6, 0.15, 1.2], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 35, color: PLANK, tags: ["loose"],
      settle: { onto: ["lift-rail-a", "lift-rail-b"], pos: [22.5, 2.825, -7.32], rot: [0, 0, 0] } },
    { id: "mast-ledge-2", name: "Mast gantry", shape: "box", pos: [22.5, 1.35, -9.5], size: [3, 4.7, 3], color: RAIL, tags: ["deck"] },
    // 3. Plank bridge: a bridge plank hangs off the gantry's far edge. Graft it to the mast anchor.
    { id: "bridge-plank", name: "Hanging bridge plank", shape: "box", pos: [22.5, 2.55, -11.1], size: [1.2, 0.15, 2.8], rot: [Math.PI / 2, 0, 0],
      body: "dynamic", mass: 25, color: PLANK, tags: ["loose"],
      swing: { root: [22.5, 3.95, -11.1], length: 2.8, thickness: 0.15, axis: "z" } },
    { id: "mast-platform", name: "Rain Mast platform", shape: "box", pos: [22.5, 4.25, -14.5], size: [5, 0.5, 3], color: DECK, tags: ["deck"] },
    { id: "mast-anchor", name: "Mast anchor", shape: "cylinder", pos: [21.0, 5.1, -13.4], size: [0.22, 1.2], color: BARK, tags: ["anchor"],
      landing: [22.5, 4.5, -13.05] },
    { id: "mast-trunk", name: "Rain Mast", shape: "cylinder", pos: [23.8, 12.5, -15.3], size: [0.7, 16], color: BARK, tags: ["mast"] },
    { id: "mast-lamp", shape: "box", pos: [23.8, 20.9, -15.3], size: [0.8, 0.8, 0.8], body: "none", color: AMBER, tags: ["lamp", "beacon"] },
    { id: "mast-gondola", name: "Gondola", shape: "box", pos: [24.3, 5.6, -13.6], size: [1.6, 2.0, 1.4], color: 0xa8873f,
      tags: ["nograft"], use: "gondola", travel: { to: "center", entry: "gondola" } },
    { id: "mast-console", name: "Rain Mast console", shape: "box", pos: [21.4, 5.05, -15.4], size: [1.0, 1.1, 0.5], color: METAL,
      tags: ["nograft"], use: "mast" },

    // --- The forest: giant trunks, canopy above, sinkhole water far below ----
    { id: "trunk-1", name: "Giant trunk", shape: "cylinder", pos: [-10.5, -10, -8], size: [2.4, 70], color: BARK },
    { id: "trunk-2", name: "Giant trunk", shape: "cylinder", pos: [-10, -10, 7.5], size: [2.0, 70], color: BARK },
    { id: "trunk-3", name: "Giant trunk", shape: "cylinder", pos: [11, -10, 8], size: [1.8, 70], color: BARK },
    { id: "trunk-4", name: "Giant trunk", shape: "cylinder", pos: [28.5, -10, -10], size: [2.6, 70], color: BARK },
    { id: "trunk-5", name: "Giant trunk", shape: "cylinder", pos: [0, -10, 26], size: [2.2, 70], color: BARK },
    { id: "trunk-6", name: "Giant trunk", shape: "cylinder", pos: [24, -10, 24], size: [2.5, 70], color: BARK },
    { id: "canopy-1", shape: "box", pos: [0, 24, 0], size: [60, 3, 60], body: "none", color: LEAF },
    { id: "sinkhole-water", shape: "box", pos: [8, -42, 8], size: [160, 1, 160], body: "none", color: WATER, tags: ["water"] }
  ]
};
