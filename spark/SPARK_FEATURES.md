# Calyx (Spark build): features

Read from the 31 Luau scripts in `scripts/` and the 8 scenes in the Spark project on Dec 30–31, 2026, not from the design doc. A visual polish pass was still running in Spark when this was written, so the art lines may be behind.

**How to read the status column**
- **working**: the code is complete and wired up, and Spark's saved checks or a playtest have run it. "Working" here still isn't your playthrough.
- **partial**: the code exists, but part of it is missing, only tested in simulation, or depends on things the code can't show (assigned sound clips, scene wiring).
- **planned**: in the design, with no code found.

The verbs and story beats mostly live in one large script, `GraftingFork.lua` (1,277 lines).

## Core gameplay

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Graft (fusing) | Tap one tine to a material to sample it, then tap a second material to fuse them for good. One side must be living growth. Two fixed structures can't fuse. | working | GraftingFork.lua, Graftable.lua |
| Physical fusion | Loose props and spans are joined with joints. How heavy a prop is (light/medium/heavy) changes how it reads. | working | GraftingFork.lua, LooseProp.lua |
| Graft spans | A broken vine-plank chain pulls up into a level bridge once both ends are grafted. | working (in simulation) | GraftSpan.lua |
| Prune | Q shears the growth at the aim point into recoiling ends with permanent scar knots. Nothing shrinks away. Clears blocking colliders and drops anything the vine held up. | working | GraftingFork.lua, Pruneable.lua |
| Trace | T sends a pulse (1 resin, 1.5 s cooldown) that lights hidden routes, weak supports and planned cut points nearby. Learned at a Listening Root. | working | GraftingFork.lua, TraceNetwork.lua |
| Divert | Leads a water sample into a dry bed (2 resin). Wet Crown's bed also floods the lower service lane. | working | DivertTarget.lua, GraftingFork.lua |
| Resin economy | Resin is both currency and mana. Tank holds 6 and a run starts with 3. Costs: graft, prune, sever, trace, seal and writ 1 each; divert 2. | working | GraftingFork.lua |
| Resin pods | F stores a pod as +1 resin; tapping eats it for 40 health. One or the other, never both. | working | GraftingFork.lua |
| Resin blooms | Harvest for up to +2 resin. A full tank refuses the harvest. | working | GraftingFork.lua |
| Resin seals | Set a crack, split lashing or leaking bladder with 1 resin. This reveals a secret path or powers a lift. | working | ResinSeal.lua, ResinLift.lua |
| Tank upgrade | A larger tank on a rack adds +2 capacity, once per run. | working | Interactable.lua |
| Thornwood writs | Buy a pruning writ for 1 resin. The clerk refuses until you have Prune. The writ covers the cut. | working | GraftingFork.lua |
| District rules | Scene settings for civic permits (Firstbloom) and required writs (Thornwood). | partial (only the settings were read; enforcement wasn't traced line by line) | GraftingFork.lua |
| Precarious trunk | In Dead Head, an unfused trunk rolls out under Mara's weight and stays fallen. Fused, it holds. | working (in simulation) | PrecariousTrunk.lua |
| Rain Mast climb | Three fusion beats: a loose step, a lift segment used as scaffold, and a plank bridge. | working (you confirmed the bridge Dec 22) | MastClimbBeat.lua |
| Archive ending | Reading the Archive ends the run and notes how Mara got in (door or window route). R replays. | partial (the code is there; no full run to the Archive has been played) | ArchiveEnding.lua |
| Wet Crown slice | Three combinable approaches: graft the grove path, expose the forged consent records, or wreck the winch. Waiting out the monsoon ends the slice with local consequences. | working (in simulation) | WetCrownDirector.lua, CalyxDirector.lua |
| Strangler Ward slice | Reach the ledger house by prune, crew causeway or Divert-drained cistern. Optional weaver, signal mirror and survey bridge. | working (in simulation) | StranglerWardDirector.lua |
| Other districts' story | Firstbloom, Fallen Petal, Dead Head, Thornwood and Calyx Center have no director scripts. Their beats come from interactables (tool roll, notes, resin kit, listening root, Drain lesson, writ desk), residents and district intros. | partial | Interactable.lua, Resident.lua, DistrictIntro.lua |

## Controls

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Movement | WASD to move, mouse to look, Shift to sprint, Space to jump, Esc frees the cursor. Can push props. | working | FirstPersonController.lua |
| Fork input | Click or E taps, Q prunes, T traces, F stores a pod or drains. | working | GraftingFork.lua |
| Touch controls | On-screen stick, look and hold buttons for touch devices. | partial (not tested on a phone) | TouchControls.lua |
| Start tilt and capture fix | The camera starts tilted slightly down, and mouse movement is ignored for 2 frames when the cursor is captured. Spark added this on Dec 30. | working (checked in play) | FirstPersonController.lua |

## Player abilities

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Earned verbs | Graft from the start. Prune, Resin, Divert, Trace and Drain are each earned in a district and kept for the run. Nothing is innate. | working | GraftingFork.lua |
| Drain | After the Dead Head lesson, F draws sap from living plants: +35 health from sap plants, +25 from other growth. Drained plants brown for good. | working | GraftingFork.lua, Interactable.lua |
| Health (Vitality) | No health bar. Damage shows as a crimson edge vignette, fork flicker, breathing and a status word (winded, bleeding sap, fading). | working (how readable it is still needs your judgment) | Vitality.lua |
| Death and respawn | At zero health Mara blacks out, comes to at the last firm footing and spills some resin. | working | Vitality.lua, FirstPersonController.lua |

## Enemies / AI

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Enemies | There are no hostile characters or combat in the code. | none found (not in the design either) | – |
| Residents | Walk a short route or hold a post. When Mara is close they stop, turn to her and say one line. 34 residents across 7 districts, per the Dec 23 notes. | working | Resident.lua |
| Guard drawn off | A Strangler Ward guard leaves via the signal mirror. This is scripted, not AI. | working (in simulation) | StranglerWardDirector.lua |

## Levels

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Intro / Rain Mast | The crash deck, two routes, the Mast climb, and a gondola to the Center. The scene is named "Scene" and is the startup scene. | working | Intro.lua, RainMast.lua |
| Calyx Center | Hub around the moat, with the Archive. | partial (no director; the Archive route hasn't been played through) | ArchiveEnding.lua |
| Six petals | Firstbloom, Wet Crown, Strangler Ward, Fallen Petal, Dead Head and Thornwood each exist as a scene. | working (Wet Crown and Strangler Ward have full slices; the others are lighter) | scenes, DistrictExit.lua |
| District travel | Exit zones carry the fork's state over and load the next scene. | working | DistrictExit.lua |
| Hazards | The sluice current sweeps Mara back until it's drained. | working | SluiceDrain.lua |

## UI

| Feature | What it does | Status | Main file |
|---|---|---|---|
| HUD | Prompt, fork status, carried sample, toasts, objective, cards and fades, on dark teal and gold panels. While a story card is open, prompts and toasts are held back. | working | Hud.lua |
| Fork status panel | Kept to 2 lines with shorter wording. Spark checked it in play after storing a pod. | working | Hud.lua, GraftingFork.lua |
| Intro captions | Fade from black, three captions, the beacon flare, then a controls hint on a backing panel. Any key skips. | working (checked in play) | Intro.lua |
| Title card | The title card currently reads "SECOND GROWTH". The title isn't settled. | working | scene UI |

## Audio

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Sound hub | Named slots for tap, sample, graft, refuse, wither, harvest, seal and thunder. An empty slot plays nothing. | partial (the code can't show which clips are assigned) | Sfx.lua |
| Storm | Rain loop, lightning flashes and thunder. | working | StormFx.lua |
| Ambient cues | Sounds and pulsing lights that draw the player toward something without a marker. | partial (depends on assigned clips) | AmbientCue.lua |
| Breathing | Low-health breathing on its own audio source. | partial (depends on the clip) | Vitality.lua |
| Music | No music system found. | planned | – |

## Visuals

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Fork presentation | Tap jab, scissor shear pose, held sample with leaf tint, resin bead, and a glass water vial (added Dec 30). | working (vial checked in play by Spark) | ForkVisuals.lua |
| Strands and scars | Growing graft strands, withering, cut ends curling, scar knots. | working | GraftingFork.lua |
| Art pass | Treetop dressing across all 8 scenes: lamps, ferns, seed pods, moss clumps, stalls. Dressing is scene objects, not scripts, so it is not in this folder. | partial (polish pass under way Dec 30–31) | scenes (in Spark only) |
| Rain Mast | Spinning mirrors and the arrival beat. | working | RainMast.lua |

## Saving / progression

| Feature | What it does | Status | Main file |
|---|---|---|---|
| Run state | Spark's Storage saves verb unlocks, resin, tank size, writs, last district and Wet Crown choices. | working | GraftingFork.lua |
| Fresh run reset | Starting from the crash bumps the run id and resets per-run unlocks, flags, writs and drained plants. | working | GraftingFork.lua |
| Stays gone | Drained plants, harvested blooms and taken pods stay gone for the rest of the run, even after leaving and coming back. | working | StaysDrained.lua, GraftingFork.lua |
| Wet Crown choices | Saved and carried into Strangler Ward. | working | WetCrownDirector.lua, StranglerWardDirector.lua |
| Save slots / menu | No save menu or save slots. Saving is automatic. | planned / none | – |

## Technical setup

| Item | Detail | Status | Main file |
|---|---|---|---|
| Engine | Unity Spark (closed beta). It runs in the browser and needs WebGPU, so it needs a real graphics card. | working | – |
| Language | Luau-style Lua: 31 scripts, about 3,930 lines. No C#. | working | – |
| Libraries | Only Spark's built-ins (Storage, SceneManager, Input, physics, UI). No outside libraries. | working | – |
| Saved checks | 20 automated checks in Spark's test runner. They use teleport and simulated input, and they change the editor's save data. | working | GraftingFork.lua helpers |
| Template assets | A StarterAssetsThirdPerson folder from a template is still in the project. | not checked whether it's used | – |
| Publishing | Nothing is published. | – | – |

## Known bugs and loose ends

1. **The test save is dirty.** Spark's checks and playtests on Dec 30 left one Strangler Ward pod marked taken and about 18 resin in the editor save. Starting a fresh run from the crash should reset it. Your next playthrough should start from the crash.
2. **Toasts behind the held fork.** The toast backing was see-through, so the held fork and vial glow showed through toast text. `Hud.lua` now sets the backing to 0.96 opacity. Not checked in play yet.
3. **GraftingFork is one 1,277-line script.** It holds the economy, verbs, prompts, saving and story hooks. The planned split into smaller scripts was put off.
4. **Misleading name.** `CalyxDirector.lua` actually runs the Wet Crown arrival, not Calyx Center.
5. **Thin districts.** Firstbloom, Fallen Petal, Dead Head, Thornwood and Calyx Center have no director scripts, so their story beats are lighter than Wet Crown and Strangler Ward.
6. **Sound clips unconfirmed.** The code can't show which slots have clips. Empty slots are silent.
7. **Four bugs found Dec 23 look fixed in code, but none has been checked in play:**
   - tank upgrade farming (now once per run)
   - writs lost on exit (now saved)
   - pods and blooms respawning (now stay gone)
   - writs sold before Prune (the clerk now refuses)
8. **Zero-resin soft-lock.** You can reach 0 resin with no refill, by design. It's yours to judge in play.
9. **Nothing has been played end to end.** There's been no uninterrupted run from the crash to the Archive, and no published-build check.
10. **Ending card leaves out Drain.** `ArchiveEnding.lua` lists the verbs Mara earned but has no line for Drain.
