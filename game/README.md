# Calyx: Three.js port (working build)

The Unity Spark version of Calyx, rebuilt for the browser with [three.js](https://threejs.org)
for 3D and [Rapier](https://rapier.rs) for physics. No build step and nothing to install:
both libraries are copied into `vendor/`.

The older Dec 22 prototype at the repository root is untouched.

## Play it

Browsers won't load modules from a file opened directly, so serve this folder with any
static file server and open the address it prints. For example, from this `game` folder:

```
npx http-server -c-1 .
```

or

```
python3 -m http.server
```

Click **Wake up**, then use the mouse to look. `Esc` frees the cursor; click the game to look again.

## Check it

```
node tests/run-tests.mjs
```

The checks drive the real player and physics code with scripted input: standing, walking,
the rails, falling and respawning on firm deck, both routes' terrain, the flood blocking the
channel, the gap being unjumpable, and loose crates. Playing it is still the real test.

## Layout

- `index.html`, `styles.css`: page, HUD and start screen.
- `src/main.js`: starts physics and runs the game loop at a fixed 60 steps a second.
- `src/world.js`: builds physics from a level's pieces. No three.js, so tests can use it.
- `src/player.js`: first-person movement on a kinematic capsule; tracks last firm footing.
- `src/view.js`: draws the level and moves the loose pieces.
- `src/fork.js`: the grafting fork: aim, seat a tine, fuse; hanging spans and settling pieces.
- `src/run.js`: what Mara knows and carries (resin), and things used with E (bloom, sluice, mast).
- `src/interact.js`: one E key: use the thing under the reticle, or graft.
- `src/math.js`: small vector and quaternion helpers.
- `src/input.js`, `src/hud.js`: keyboard and mouse; objective, prompt, fork status and messages.
- `src/audio.js`, `src/storm.js`, `src/intro.js`: synthesized sound, the monsoon, the arrival captions.
- `src/levels/opening.js`: the crash deck, both routes and the Rain Mast, as plain data.
- `src/levels/center.js`: Calyx Center and the Archive. `src/levels/index.js` lists every district.
- `src/levels/shell.js`: the shared frame of a petal (arrival, civic strand, root strand, node).
- `src/levels/*.js`: one file per district (opening, center and the six petals).
- `tests/run-tests.mjs`: headless checks.
- `vendor/`: three.js r188 and Rapier 0.21 (compat build), with their licences.

## Status

Done (the opening, crash deck to Rain Mast):
- movement, falling and respawn on last firm footing
- Graft: permanent fusing (loose + loose becomes one body, loose + fixed is fixed for good)
- upper route: the hanging vine span grafts to the east anchor
- rootworks route: harvest the Resin Bloom (learn Resin, tank 3/6), seal the sluice (1 resin), the flood drains
- Rain Mast climb: fuse the loose step, lock the broken lift on its rail, swing the bridge plank to the mast anchor
- Rain Mast console ends the opening objective
- Spark's resin economy: tank 6, a run starts with 3, graft/prune/seal 1; blooms +2 (a full tank refuses)
- resin pods: F stores one (+1 resin), E eats one (+40 health), never both
- vitality: no health bar; crimson edge, status words; falling hurts; blackout spills 2 resin
- Prune (Q), earned from the graftwright's tool roll: splits a grafted span (halves recoil to their
  posts), frees a fused piece, cuts prunable growth; every cut leaves a scar knot

- intro: fade from black, three captions, the beacon flares; any key skips
- storm: rain around the camera, lightning, thunder; synthesized sounds for the fork (no audio files)
- gondola from the Rain Mast to Calyx Center; districts carry the run over (resin, verbs, things taken stay gone)

Done (Calyx Center):
- single strand: one civic avenue into a ring around the moat; six petal gates (districts not in the port yet)
- the moat vine grafts across to the Archive island
- the Archive, hard way: fuse the six slick crates into a staircase and climb in through the clerestory
- the Archive, long way: strangler seal (Prune), floodgate (needs Divert), counterweight seam (needs Trace),
  then a resin set lifts the door. Divert and Trace come with Wet Crown and Fallen Petal.
- reading the ledgers ends the run and says how Mara got in; Begin again restarts
- resin in the Center: two blooms, a pod, the larger tank (+2 capacity, once per run)

Done (petals, so far):
- Wet Crown: learn Divert at the diverter's kit; the spring feeds the Lower Ward shelter line or the
  renewal crew trough, never both; graft the grove path, pin up the real consent records, or cut the
  winch cable; waiting out the monsoon shows what came of it
- Fallen Petal: learn Trace (T) at the listening stump; the civic walk is cut; the ghost root span
  takes only on the anchor Trace reveals; the Removal Yard's Turning Order and chalked ghost map
- Strangler Ward: prune the strangler curtain, flash the signal mirror to draw the causeway guard off,
  or Divert the cistern to drain the east walk; the load-bearing strangler drops a stall's roof
- Dead Head: no civic strand; graft the root span across the withdrawn bridge; the fallen trunk rolls
  out half a second after you trust it unless it's fused; learn Drain (F) in the Last Garden
- Firstbloom: grafts take only at brass-stamped civic anchors; Prune opens the ornamental curtains
- Thornwood: cuts on registered growth need a writ from the Writ Desk (1 resin; the clerk refuses without
  Prune); the writ covers the cut; the root way is unregistered
- residents turn to Mara and answer to the strand she came by and what she's done
- every petal has a civic strand and a root strand that rejoin at its node (Dead Head: root only)

Next: the art pass (treetop dressing, materials, ferns, moss, lamps, the fork in hand), then polish.
Decided (Ivy, Dec 31): crate-to-crate grafts stay allowed, unlike the Spark code (one side living),
so the Archive's hard way (six crates fused into a staircase) works.

## The opening, rebuilt from Spark

`src/levels/opening.js` is generated from the Spark scene itself: every piece's position, size,
rotation and material was read out of the Spark editor and converted to Three.js coordinates by
`tools/spark-to-level/build_level.py`. Gameplay roles (the hanging span, the sluice, the lift, the
mast climb) are mapped by Spark name in `opening.map.json`. Lanterns, the plane wreck and the tall
jungle are Spark models or instanced copies that couldn't be read out, so they're approximations
(`opening_extra.py`). Textures come from `tools/gen-textures.py` (run it with Python, numpy and Pillow).
The first greybox opening lives on as a test fixture in `tests/fixtures/greybox.js`.
