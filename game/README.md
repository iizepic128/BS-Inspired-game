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
- `src/fork.js`: the grafting fork: aim, seat a tine, fuse.
- `src/math.js`: small vector and quaternion helpers.
- `src/input.js`, `src/hud.js`: keyboard and mouse; objective, prompt, fork status and messages.
- `src/levels/opening.js`: the crash deck, both routes and the Rain Mast, as plain data.
- `tests/run-tests.mjs`: headless checks.
- `vendor/`: three.js r188 and Rapier 0.21 (compat build), with their licences.

## Status

Done: movement, falling and respawn, greybox crash deck, both routes' terrain, Rain Mast placeholder,
Graft (permanent fusing: loose + loose becomes one body, loose + fixed is fixed for good), the hanging
vine span that grafts to the east anchor (upper route).

Next: the Resin Bloom and sluice, the Rain Mast climb, then the rest of the Spark build.
See the port plan for the order.
