# Calyx: the Unity Spark build

This folder is a copy of the Calyx game as it stands in Unity Spark, taken on Dec 31, 2026. Calyx is a first-person game set in a treetop city. You play Mara, who carries a grafting fork that fuses and cuts living growth.

The game itself lives in Spark, Unity's browser editor. This folder holds everything Spark lets you take out of it: the game's code and a record of its settings. The 3D scenes and art are not here (see "What isn't in this folder").

## What's here

| Path | What it is |
|---|---|
| `scripts/` | All 31 game scripts, exactly as they are in Spark (Luau, about 3,900 lines). Each one was checked character for character against Spark. |
| `config/project-settings.json` | The project settings and scene list, copied by hand from Spark's settings screen. Spark doesn't read this file. |
| `SPARK_FEATURES.md` | Every feature found in the code, marked working, partial or planned, with the main file for each, plus known bugs. |

The biggest script is `GraftingFork.lua` (1,277 lines). It runs the fork's verbs, the resin economy, saving and many story beats. `SPARK_FEATURES.md` maps the rest.

## How to run it

There is nothing to install, build or run on your own computer. The game only runs inside Spark:

1. Open Unity Spark at spark.unity.com in a browser that supports WebGPU, such as a recent Chrome, on a computer with a real graphics card.
2. Sign in with the Unity account that owns the project, and open the project named "Impossible City Vibe Code".
3. Press Play in the editor. The startup scene is "Scene" (the crash and the Rain Mast).

Building and publishing are done with Spark's own Publish button. The game has not been published.

## What it needs

- **Unity Spark.** It's a closed beta, so you need an invited Unity account.
- **A WebGPU browser and a graphics card.** Spark's editor doesn't run on software rendering.
- **No other services.** There's no server, database, API key or outside library. Saving uses Spark's built-in Storage, and the scripts use only Spark's built-in API (Storage, SceneManager, Input, physics, UI).

There is no `package.json`, lockfile or build script, because Spark doesn't use them.

## What isn't in this folder

Spark has no export or download for projects, so these stay in Spark and can't be copied out:

- **The 8 scenes** and everything placed in them: the level geometry, lights, residents, interactables and the art pass.
- **Prefabs.**
- **Models, textures and materials.** Many are Spark-generated or built in.
- **Audio clips and fonts.**
- **Which objects each script is attached to**, and the values set on them in the editor.

To keep a full copy of the scenes, the closest thing Spark offers is "Make a copy", which duplicates the project inside Spark.

## Moving it elsewhere

These scripts are written against Spark's API, so they won't run in another engine as they are. They're a working reference for the rules and the story logic.
