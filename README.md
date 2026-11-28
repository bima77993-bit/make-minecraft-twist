# Skyflip Isles

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/bima77993-bit/make-minecraft-twist/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A voxel sandbox with a twist, built for [make.fun's Make Minecraft bounty](https://make.fun/bounty/make-minecraft-01).

**The twist: gravity flips.** Gravity always pulls toward the nearest island's
surface. Walk off the edge of the upper island and you fall **UP**, landing on
the upside-down island below it — and back again. Mine, build, and explore both
sides of the sky.

## How to play

- **WASD** move · **Mouse** look (click to lock the pointer) · **Space** jump
- **Left-click** mine a block · **Right-click** place the selected block
- **1–8** pick a block · **E** use the Sky Beacon · **Esc** pause · **R** restart
- **Goal:** collect **6 Sky Crystals** (only on the lower, upside-down island),
  carry them to the **Sky Beacon** on the upper island, press **E** to win.
- **Fail:** fall into the void and you lose a life. Three lives; at zero, game over.

## Run it

```bash
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

The game is plain static files under `game/` (three.js vendored locally under
`game/vendor/`, no network requests). `main.ts` copies `game/` and `screenshots/`
to `/output` and writes `dossier.json`:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
