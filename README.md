# Skyflip Isles

[![Make Minecraft](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A first-person voxel sandbox where one rule of the genre is bent: gravity always
pulls toward the nearest island, and the plane halfway between the two islands is
a portal. Built for [make.fun's Make Minecraft bounty](https://make.fun/bounty/make-minecraft-01).

Two islands hang in a bright sky — a sunny green one, and an upside-down one
beneath it holding a seam of glowing **Sky Crystals**. Walk off an edge and you do
not simply fall into the void: you cross the portal, the camera rolls through a
half turn over about 0.6 seconds, and you land feet-first on the island below
while the world settles upside down around you. The HUD always shows which way
gravity is pulling, so there is never any doubt about which island has your feet.

Mine six Sky Crystals from the inverted island's underside, carry them back up to
the **Sky Beacon** on the sunny island and press **E** to light it. You have three
lives: step off sideways into open sky and the void takes one.

## Play

```bash
node serve.ts            # http://localhost:8080
```

Open it in desktop Chrome. The game is plain static files: no build step, no
network requests, and three.js is vendored under `game/vendor/`.

| Input | Action |
| --- | --- |
| **WASD** | walk |
| **Mouse** | look (click to capture the pointer) |
| **Space** | jump |
| **Left click** | mine the block under the crosshair |
| **Right click** | place the selected block |
| **1–8** | choose Grass, Dirt, Stone, Wood, Leaves, Sand, Sky Crystal or Cloud |
| **E** | light the Sky Beacon when standing beside it |
| **Arrow keys** | look without pointer capture |
| **Esc** / **R** | release the pointer / restart on an end screen |

Goal: 6 Sky Crystals → Sky Beacon → **E**. Fail: lose all 3 lives to the void.

## How the twist works

Gravity is not simply negated. A 1.8-block body cannot cross the far island
head-first: its head would hit the solid top of the island below long before its
feet reached the underside. So when the player crosses the flipping plane, the
game performs a hand-over: it sets the body just past the destination island
(y = −21.5 going down, y = 8.5 coming back), mirrors the vertical velocity, drops
the horizontal momentum, leashes the fall over the landing island, and rolls the
camera 180° smoothly. The player falls the last stretch feet-first instead of
bouncing forever in the gap.

Both islands are cut from the same wavy ellipse (one shared `rimScore`), so a
fall from either edge always has ground under it on the other island. Blocks
below the flipping plane are tinted violet and teal by the mesher, which gives
the inverted island its own palette while the eight mineable materials stay the
same. Because a sun overhead would leave the inverted island's walking surface in
shadow, the stage adds a cool underglow, a warm bounce and a bright hemisphere
fill, so the underside stays readable.

## Layout

- `game/index.html` — the page, HUD markup and styles.
- `game/src/settings.js` — every tuned number (island heights, flipping plane, body, rules).
- `game/src/seeded-random.js` — deterministic hashes used by world generation.
- `game/src/block-catalog.js` — the eight blocks, hotbar order and atlas tiles.
- `game/src/procedural-textures.js` — canvas-painted 16 px tiles and the glow sprite.
- `game/src/island-world.js` — island generation, beaches, trees, crystal seam, landing queries.
- `game/src/voxel-mesh.js` — exposed-face mesher and the violet/teal underside tint.
- `game/src/block-physics.js` — per-axis box movement and landings.
- `game/src/camera-look.js` — yaw/pitch/roll camera maths and aim helpers.
- `game/src/sky-stage.js` — renderer, sky, light rig, clouds and the Sky Beacon.
- `game/src/game-hud.js` — DOM updates for the HUD and screens.
- `game/src/sound-kit.js` — synthesised WebAudio cues.
- `game/src/main.js` — run state, input, the portal hand-over and the loop.
- `game/vendor/three.module.min.js` — vendored three.js build; its MIT header is embedded in the file.
- `screenshots/` — four real renders; the first by name is the cover.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the dossier.
- `serve.ts` — local play-test server for `game/`.
- `shots.json` — what each screenshot shows.

Hand in:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
