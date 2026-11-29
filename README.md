# Skyflip Isles

[![Make Minecraft](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A first-person voxel sandbox where one rule of the genre is bent: gravity pulls
toward the nearest island, and the plane halfway between the two islands is a
portal. Built for [make.fun's Make Minecraft bounty](https://make.fun/bounty/make-minecraft-01).

Two islands hang in a bright sky — a sunny green one, and an upside-down one
beneath it holding a seam of glowing **Sky Crystals**. Walk off an edge and you
do not simply fall into the void: you cross the portal, the camera rolls through
a half turn over about 0.6 seconds, and you land feet-first on the island below
while the world settles upside down around you.

## v2: the twist arrives on a schedule

The first version hid its best idea behind an edge walk that a thirty-second
play-test often never took. v2 puts the twist in front of the player:

- **Scheduled auto-flip.** The first flip fires at **t = 10 s** with no input at
  all, then roughly every **17 s**. A countdown pill — `FLIP IN N` — is on screen
  from the first playable frame. Three seconds before the flip,
  **BRACE FOR THE FLIP** pulses below it. The manual edge-flip still works, and
  a manual flip resets the countdown.
- **A gem in the flip's path.** One Sky Crystal sits in the spawn column on the
  inverted island. A player who never touches a key is handed through the portal
  at ten seconds, falls onto that column and collects the crystal on contact:
  **0 → 1 gem within about eleven seconds**.
- **A live checklist.** The old one-line objective is gone. The top-left panel
  shows `GEMS n/6` and `BEACON: DORMANT / READY / LIT`, updated the moment a gem
  is touched and the moment the beacon lights.
- **The isle dissolves.** Every few seconds a column near the player creaks and
  blinks for **2.2 s**, then collapses through **both** islands, leaving a real
  shaft to the void. The first collapse is always underfoot, so standing still
  teaches the threat and kills in roughly twenty seconds. The flip is the escape:
  the floor disappears, the ceiling becomes a floor.

The scheduled flip is a hand-over, not a teleport with no cost: the body still
has to fall the last stretch and land, the camera still rolls 180°, and the
landing is still leashed over the destination island. The one difference is that
the timer, not a walk off the rim, pulls the trigger.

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
| **Space** | jump — never the flip |
| **Left click** | mine the block under the crosshair |
| **Right click** | place the selected block |
| **1–8** | choose Grass, Dirt, Stone, Wood, Leaves, Sand, Sky Crystal or Cloud |
| **E** | light the Sky Beacon when standing beside it |
| **Arrow keys** | look without pointer capture |
| **Esc** / **R** | release the pointer / restart on an end screen |

Goal: 6 Sky Crystals → Sky Beacon → **E**. Fail: lose all 3 lives to the void.

## How the flip works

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

The decay threat is deliberately small: a warning crack overlay, one column at a
time, and a hard shaft through both plates. It is a second system, not a second
game — no score counter, no particle polish. A collapse removes the three solid
cells at the surface of the chosen column on the sunny island and the three at
the matching surface on the inverted island. If the player was standing on the
sunny cell that vanished, the fall skips the portal on purpose and drops to the
void; a respawn rebuilds a small pad around the spawn.

## Layout

- `game/index.html` — the page, HUD markup and styles.
- `game/src/settings.js` — every tuned number (island heights, flipping plane, body, auto-flip, decay, welcome gem).
- `game/src/seeded-random.js` — deterministic hashes used by world generation.
- `game/src/block-catalog.js` — the eight blocks, hotbar order and atlas tiles.
- `game/src/procedural-textures.js` — canvas-painted 16 px tiles and the glow sprite.
- `game/src/island-world.js` — island generation, beaches, trees, crystal seam, landing and collapse queries.
- `game/src/voxel-mesh.js` — exposed-face mesher and the violet/teal underside tint.
- `game/src/block-physics.js` — per-axis box movement and landings.
- `game/src/camera-look.js` — yaw/pitch/roll camera maths and aim helpers.
- `game/src/sky-stage.js` — renderer, sky, light rig, clouds, crack overlay and the Sky Beacon.
- `game/src/game-hud.js` — DOM updates for the checklist, countdown, warnings and screens.
- `game/src/sound-kit.js` — synthesised WebAudio cues, including the crack and crumble.
- `game/src/main.js` — run state, input, the scheduled flip, the portal hand-over, pickup and decay direction.
- `game/vendor/three.module.min.js` — vendored three.js build; its MIT header is embedded in the file.
- `screenshots/` — four real renders; the first by name is the cover and shows the countdown.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes the dossier.
- `serve.ts` — local play-test server for `game/`.
- `shots.json` — what each screenshot shows.

Hand in:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
