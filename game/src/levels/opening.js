// The opening: the crash deck, the two ways toward the Rain Mast, and the mast itself.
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
//   tags      free labels: "deck" is firm footing, "loose" can be picked up / fused later

const BARK = 0x3b2a20;
const DECK = 0x6b5640;
const PLANK = 0x8a6d4c;
const RAIL = 0x4a3a2b;
const METAL = 0x9aa3a6;
const SCORCH = 0x2a2522;
const LEAF = 0x1f3a2a;
const WATER = 0x1c4a52;
const AMBER = 0xd08a2c;

export const opening = {
  name: "Crash Deck",
  objective: "Reach the Rain Mast",
  objectiveDetail: "The span east is broken. Water fills the rootworks below.",
  spawn: { pos: [-4.5, 0.05, 3.5], yaw: -0.9 },
  fallLimitY: -20,
  pieces: [
    // --- Crash deck -------------------------------------------------------
    { id: "crash-deck", shape: "box", pos: [0, -0.25, 0], size: [16, 0.5, 12], color: DECK, tags: ["deck"] },
    { id: "rail-west", shape: "box", pos: [-7.95, 0.5, 0], size: [0.1, 1, 12], color: RAIL },
    { id: "rail-south-a", shape: "box", pos: [-2.5, 0.5, 5.95], size: [11, 1, 0.1], color: RAIL },
    { id: "rail-north", shape: "box", pos: [-1, 0.5, -5.95], size: [14, 1, 0.1], color: RAIL },

    // The wreck: torn fuselage pitched into the deck, a snapped wing, scorch.
    { id: "wreck-fuselage", shape: "box", pos: [-2.6, 1.0, -2.4], size: [2.2, 2.0, 7.0], rot: [0.18, 0.55, 0.22], color: METAL },
    { id: "wreck-cowling", shape: "box", pos: [0.8, 0.45, -4.4], size: [1.4, 0.9, 1.2], rot: [0.3, 1.1, 0.4], color: METAL },
    { id: "wreck-wing", shape: "box", pos: [-5.6, 0.25, -0.6], size: [5.5, 0.18, 1.6], rot: [0.05, -0.35, -0.12], color: METAL },
    { id: "wreck-scorch", shape: "box", pos: [-2.2, 0.005, -1.6], size: [5, 0.01, 4], body: "none", color: SCORCH },

    // Loose things a graftwright could use. They fall, tumble and get pushed around.
    { id: "crate-a", shape: "box", pos: [2.5, 0.4, 2.0], size: [0.8, 0.8, 0.8], body: "dynamic", mass: 25, color: PLANK, tags: ["loose"] },
    { id: "crate-b", shape: "box", pos: [3.3, 0.4, 2.4], size: [0.8, 0.8, 0.8], body: "dynamic", mass: 25, color: PLANK, tags: ["loose"] },
    { id: "plank-a", shape: "box", pos: [4.5, 0.1, -2.5], size: [0.5, 0.12, 3.2], body: "dynamic", mass: 12, color: PLANK, tags: ["loose"] },
    { id: "lamp-post-wreck", shape: "box", pos: [1.5, 1.2, 4.8], size: [0.12, 2.4, 0.12], color: RAIL },
    { id: "lamp-wreck", shape: "box", pos: [1.5, 2.45, 4.8], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },

    // --- Upper route: the broken span to the east --------------------------
    // The crash deck stops at x = 8; the outer terrace starts at x = 14. A six-metre drop
    // to the sinkhole. Later: graft a span between the two vine anchors.
    { id: "anchor-west", shape: "cylinder", pos: [7.6, 0.6, -1.5], size: [0.25, 1.2], color: BARK, tags: ["anchor"] },
    { id: "span-stub-west", shape: "box", pos: [8.6, -0.1, -1.5], size: [1.2, 0.15, 1.4], rot: [0, 0, -0.25], color: PLANK },
    { id: "span-stub-east", shape: "box", pos: [13.3, 0.35, -1.5], size: [1.0, 0.15, 1.4], rot: [0, 0, 0.3], color: PLANK },
    { id: "outer-terrace", shape: "box", pos: [19, 0.25, -3], size: [10, 0.5, 10], color: DECK, tags: ["deck"] },
    { id: "anchor-east", shape: "cylinder", pos: [14.4, 1.1, -1.5], size: [0.25, 1.2], color: BARK, tags: ["anchor"] },

    // --- Rootworks route: down the ramp, across the flooded channel ---------
    { id: "rootworks-ramp", shape: "box", pos: [5.5, -2.4, 10.3], size: [3, 0.4, 10.5], rot: [0.5, 0, 0], color: PLANK, tags: ["deck"] },
    { id: "rootworks-deck", shape: "box", pos: [6, -5.25, 18.5], size: [10, 0.5, 8], color: DECK, tags: ["deck"] },
    // Flooded channel between the rootworks deck and the climb back up. Drains later.
    { id: "flood-channel-floor", shape: "box", pos: [13.5, -5.25, 18.5], size: [5, 0.5, 8], color: DECK, tags: ["deck"] },
    { id: "flood-water", shape: "box", pos: [13.5, -3.9, 18.5], size: [5, 2.2, 8], body: "none", color: WATER, tags: ["water"] },
    { id: "flood-barrier", shape: "box", pos: [11.2, -3.5, 18.5], size: [0.2, 4, 8], body: "static", color: WATER, tags: ["invisible", "flood"] },
    { id: "rootworks-far", shape: "box", pos: [19, -5.25, 15], size: [6, 0.5, 14], color: DECK, tags: ["deck"] },
    { id: "rootworks-climb", shape: "box", pos: [19, -2.3, 5.6], size: [3, 0.4, 9.5], rot: [0.62, 0, 0], color: PLANK, tags: ["deck"] },
    { id: "lamp-rootworks", shape: "box", pos: [3, -4.0, 21.5], size: [0.35, 0.35, 0.35], body: "none", color: AMBER, tags: ["lamp"] },

    // --- Rain Mast (placeholder until the climb is built) -------------------
    { id: "mast-base", shape: "box", pos: [21, 0.75, -6.5], size: [3, 0.5, 3], color: RAIL },
    { id: "mast-trunk", shape: "cylinder", pos: [21, 9, -6.5], size: [0.7, 16], color: BARK, tags: ["mast"] },
    { id: "mast-lamp", shape: "box", pos: [21, 17.4, -6.5], size: [0.8, 0.8, 0.8], body: "none", color: AMBER, tags: ["lamp", "beacon"] },

    // --- The forest: giant trunks, canopy above, sinkhole water far below ----
    { id: "trunk-1", shape: "cylinder", pos: [-10.5, -10, -8], size: [2.4, 70], color: BARK },
    { id: "trunk-2", shape: "cylinder", pos: [-10, -10, 7.5], size: [2.0, 70], color: BARK },
    { id: "trunk-3", shape: "cylinder", pos: [11, -10, 8], size: [1.8, 70], color: BARK },
    { id: "trunk-4", shape: "cylinder", pos: [26, -10, -9], size: [2.6, 70], color: BARK },
    { id: "trunk-5", shape: "cylinder", pos: [0, -10, 26], size: [2.2, 70], color: BARK },
    { id: "trunk-6", shape: "cylinder", pos: [24, -10, 24], size: [2.5, 70], color: BARK },
    { id: "canopy-1", shape: "box", pos: [0, 24, 0], size: [60, 3, 60], body: "none", color: LEAF },
    { id: "sinkhole-water", shape: "box", pos: [8, -42, 8], size: [160, 1, 160], body: "none", color: WATER, tags: ["water"] }
  ]
};
