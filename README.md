# Skyflip Isles

[![Make Minecraft](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A first-person voxel sandbox with one rule of the genre bent: gravity always
pulls toward the nearest island, and the plane halfway between the two islands
is a portal. Built for [make.fun's Make Minecraft bounty](https://make.fun/bounty/make-minecraft-01).

Two islands hang in a bright sky: a sunny green one, and an upside-down one
below it holding a seam of glowing **Sky Crystals**. Walk off an edge and you
do not fall into the void — you flip over, drop *up* onto the island below, and
land feet-first while the camera rolls through the half turn. The HUD always
says which way gravity is pulling, so you are never lost about which island has
your feet.

Mine six Sky Crystals out of the inverted island's underside, carry them back up
to the **Sky Beacon** on the sunny island and press **E** to light it. Three
lives; step off sideways into space and the void takes one.

## Play

```bash
node serve.ts            # http://localhost:8080
```

Open it in desktop Chrome (the game is plain static files — no build step, no
network requests, three.js is vendored under `game/vendor/`).

| Input | Action |
| --- | --- |
| **WASD** | walk |
| **Mouse** | look (click to capture the pointer) |
| **Space** | jump |
| **Left click** | mine the block under the crosshair |
| **Right click** | place the selected block |
| **1–8** | choose Grass, Dirt, Stone, Wood, Leaves, Sand, Sky Crystal or Cloud |
| **E** | use the Sky Beacon when standing next to it |
| **Arrow keys** | look without pointer capture |
| **Esc** / **R** | release the pointer / restart on an end screen |

Goal: 6 Sky Crystals → Sky Beacon → **E**. Fail: lose all 3 lives to the void.

## How the twist works

Gravity is not simply negated. A 1.8-block body cannot pass the far island
head-first, so when the player crosses the plane between the islands the game
performs a hand-over: it places the body just past the destination island, mirrors
the vertical velocity, drops horizontal momentum, leashes the fall over the
landing island, and rolls the camera 180° over about 0.6 s. The player falls the
last stretch feet-first instead of bouncing forever in the gap.

Both islands are cut from the same wavy ellipse, so a fall from one edge always
has ground under it on the other island. Blocks below the flip line are tinted
violet and teal, which gives the inverted island its own palette while keeping
the same eight mineable materials.

## Layout

- `game/index.html` — the page, HUD markup and styles.
- `game/src/settings.js` — every tuned number (island heights, flip plane, body).
- `game/src/seeded-random.js` — deterministic hashes used by world generation.
- `game/src/block-catalog.js` — the eight blocks and their atlas tiles.
- `game/src/procedural-textures.js` — canvas-painted 16 px tiles and glow sprite.
- `game/src/island-world.js` — island generation, crystals, landing queries.
- `game/src/voxel-mesh.js` — exposed-face mesh and the underside tint.
- `game/src/block-physics.js` — per-axis box movement and landings.
- `game/src/camera-look.js` — yaw/pitch/roll camera maths and aim helpers.
- `game/src/sky-stage.js` — renderer, sky, light rig, clouds, beacon.
- `game/src/game-hud.js` — DOM updates for the HUD and screens.
- `game/src/sound-kit.js` — synthesised WebAudio cues.
- `game/src/main.js` — run state, input, the portal hand-over, the loop.
- `game/vendor/three.module.min.js` — vendored three.js build (r159) and licence.
- `screenshots/` — four real renders; the first by name is the cover.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the dossier.
- `serve.ts` — local play-test server for `game/`.
- `shots.json` — what each screenshot shows.

Hand in:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
