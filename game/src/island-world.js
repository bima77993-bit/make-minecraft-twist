// The voxel world: two islands hanging in the sky, cut from the same wavy
// outline. Block ids live in a Map keyed by a packed cell, so lookups are cheap
// and a restart is one clear().
//
// The sunny isle is a meadow with trees, a ring of beach sand at its rim and a
// stone apron for the beacon. The inverted isle below is the same footprint
// turned over: grass on its underside (the surface a flipped player walks on),
// dirt, a thick stone core, and a seam of Sky Crystal that exists nowhere else.

import {
  GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, CLOUD, AIR,
} from './block-catalog.js';
import {
  ISLE_RIM, LEASH_RIM, LANDING_TOLERANCE, SUNNY_FEET_Y, SHADOW_FEET_Y,
  BEACON, WORLD_SEED,
} from './settings.js';
import { createRandom, cellNoise } from './seeded-random.js';

// Cells are packed into one integer. Seven bits per axis, biased so negative
// coordinates fit; the game never builds outside a 128-block cube.
const BIAS = 64;
const AXIS_MASK = 127;

export function packCell(x, y, z) {
  return ((x + BIAS) & AXIS_MASK)
    | (((z + BIAS) & AXIS_MASK) << 7)
    | (((y + BIAS) & AXIS_MASK) << 14);
}

export function unpackCell(key) {
  return {
    x: (key & AXIS_MASK) - BIAS,
    z: ((key >>> 7) & AXIS_MASK) - BIAS,
    y: ((key >>> 14) & AXIS_MASK) - BIAS,
  };
}

// The shared rim as a signed score: below zero is inside the island. A small
// wave term makes the coastline ragged. Because it depends only on the cell
// coordinates, the upper and lower islands have exactly the same footprint,
// which is what guarantees ground under a fall from either edge.
export function rimScore(x, z) {
  const nx = x / ISLE_RIM.x;
  const nz = z / ISLE_RIM.z;
  const wave = 0.075 * Math.sin(x * 0.83 + z * 1.27) + 0.05 * Math.cos(x * 1.51 - z * 0.61);
  return nx * nx + nz * nz - wave;
}

// Trees on the sunny isle, each rooted on a grass cell.
const TREES = [
  { x: -9, z: -6 },
  { x: 10, z: 8 },
  { x: -6, z: 10 },
  { x: 13, z: -9 },
  { x: -14, z: 4 },
  { x: 2, z: -12 },
];

// Sky Crystal clusters on the inverted isle. The first offset of each cluster
// sits in the walking-surface cell itself, so its glow is visible from below;
// the others tuck into the rock behind it.
const CRYSTAL_CLUSTERS = [
  { x: -12, z: -5 },
  { x: -3, z: -11 },
  { x: 7, z: -2 },
  { x: 14, z: 8 },
  { x: -9, z: 9 },
  { x: 1, z: 11 },
  { x: -16, z: 5 },
  { x: 11, z: -12 },
  { x: 4, z: 14 },
];

export function createWorld() {
  const cells = new Map();
  // Cells the generator filled with crystal, so a mined one counts toward the
  // goal exactly once and a crystal placed from the hotbar never does.
  const seamCrystals = new Set();

  const get = (x, y, z) => cells.get(packCell(x, y, z)) ?? AIR;
  const isSolid = (x, y, z) => cells.has(packCell(x, y, z));

  function put(x, y, z, type) {
    const key = packCell(x, y, z);
    if (type === AIR) cells.delete(key);
    else cells.set(key, type);
  }

  // One island slab. `surfaceCellY` is the cell whose walking face the player's
  // feet touch; `step` points away from that face, so the rock always grows
  // away from the walking side. The rim thins out over the last two blocks.
  function laySlab(surfaceCellY, step) {
    for (let x = -24; x <= 24; x++) {
      for (let z = -23; z <= 23; z++) {
        const rim = rimScore(x, z);
        if (rim > 1) continue;
        put(x, surfaceCellY, z, GRASS);
        put(x, surfaceCellY + step, z, DIRT);
        put(x, surfaceCellY + step * 2, z, DIRT);
        const depth = rim < 0.5 ? 4 : rim < 0.82 ? 3 : 2;
        for (let d = 3; d < 3 + depth; d++) {
          put(x, surfaceCellY + step * d, z, STONE);
        }
      }
    }
  }

  function growTree(tx, tz, baseY) {
    const trunk = 4;
    for (let h = 1; h <= trunk; h++) put(tx, baseY + h, tz, WOOD);
    const crown = baseY + trunk - 1;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -1; dy <= 2; dy++) {
          const dist2 = dx * dx + dz * dz;
          if (dist2 > 5) continue;
          // Clip the four upper corners so the crown reads as a dome.
          if (dy === 2 && dx !== 0 && dz !== 0 && dist2 > 3) continue;
          const x = tx + dx;
          const y = crown + dy;
          const z = tz + dz;
          if (y <= baseY + trunk || isSolid(x, y, z)) continue;
          put(x, y, z, LEAVES);
        }
      }
    }
    put(tx, baseY + trunk + 2, tz, LEAVES);
  }

  function scatterCloudPlatforms(rng) {
    // Two small solid cloud platforms in the gap, for building out from.
    for (const [cx, cz] of [[-27, -22], [25, 18]]) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) + Math.abs(dz) > 1 && rng() > 0.55) continue;
          put(cx + dx, -9, cz + dz, CLOUD);
        }
      }
    }
  }

  function regenerate() {
    cells.clear();
    seamCrystals.clear();
    const rng = createRandom(WORLD_SEED);

    // The sunny isle grows downward from its top face; the inverted isle grows
    // upward from its underside.
    laySlab(SUNNY_FEET_Y - 1, -1);
    laySlab(SHADOW_FEET_Y, 1);

    // A beach where the meadow meets the rim: patches of sand on the top face.
    for (let x = -22; x <= 22; x++) {
      for (let z = -21; z <= 21; z++) {
        const rim = rimScore(x, z);
        if (rim < 0.58 || rim > 1) continue;
        if (cellNoise(x, z, 17) > 0.55) continue;
        if (get(x, SUNNY_FEET_Y - 1, z) === GRASS) put(x, SUNNY_FEET_Y - 1, z, SAND);
      }
    }

    // A stone apron so the beacon can be spotted from across the meadow.
    for (let x = BEACON.x - 2; x <= BEACON.x + 2; x++) {
      for (let z = BEACON.z - 2; z <= BEACON.z + 2; z++) {
        if (isSolid(x, SUNNY_FEET_Y - 1, z)) put(x, SUNNY_FEET_Y - 1, z, STONE);
      }
    }

    for (const tree of TREES) {
      if (get(tree.x, SUNNY_FEET_Y - 1, tree.z) === GRASS) growTree(tree.x, tree.z, SUNNY_FEET_Y - 1);
    }

    scatterCloudPlatforms(rng);

    // The crystal seam: visible gems along the inverted isle's walking surface,
    // each with a couple more crystals set back into the rock.
    for (const cluster of CRYSTAL_CLUSTERS) {
      const spots = [
        [cluster.x, SHADOW_FEET_Y, cluster.z],
        [cluster.x + 1, SHADOW_FEET_Y + 1, cluster.z],
        [cluster.x - 1, SHADOW_FEET_Y + 1, cluster.z + 1],
        [cluster.x, SHADOW_FEET_Y + 2, cluster.z - 1],
      ];
      for (const [x, y, z] of spots) {
        if (!isSolid(x, y, z)) continue;
        if (get(x, y, z) === CRYSTAL) continue;
        put(x, y, z, CRYSTAL);
        seamCrystals.add(packCell(x, y, z));
      }
    }

    // Crystals in the outer rock shelf, where they show on the cliff faces as
    // gems in the stone. These are ordinary blocks and count like the rest.
    for (let x = -22; x <= 22; x++) {
      for (let z = -21; z <= 21; z++) {
        const rim = rimScore(x, z);
        if (rim < 0.7 || rim > 0.97) continue;
        if (cellNoise(x, z, 91) > 0.07) continue;
        for (const y of [SHADOW_FEET_Y + 3, SHADOW_FEET_Y + 4]) {
          if (get(x, y, z) === STONE) {
            put(x, y, z, CRYSTAL);
            seamCrystals.add(packCell(x, y, z));
          }
        }
      }
    }

    // A little hidden sparkle deeper in the rock, out of the goal's reach, so
    // the underside reads as a seam rather than a handful of set pieces.
    for (let i = 0; i < 18; i++) {
      const x = Math.round((cellNoise(i, 7, WORLD_SEED) - 0.5) * 28);
      const z = Math.round((cellNoise(7, i, WORLD_SEED) - 0.5) * 26);
      const y = SHADOW_FEET_Y + 5 + Math.floor(cellNoise(i, i + 3, 5) * 2);
      if (rimScore(x, z) < 0.55 && !isSolid(x, y, z)) {
        put(x, y, z, CRYSTAL);
        seamCrystals.add(packCell(x, y, z));
      }
    }
  }

  // Is the destination island's rock present near this column? Used by the
  // crossing rule to decide whether the fall has an island under it at all.
  function islandNear(x, z, lowY, highY, tolerance = LANDING_TOLERANCE) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    for (let dx = -tolerance; dx <= tolerance; dx++) {
      for (let dz = -tolerance; dz <= tolerance; dz++) {
        for (let y = lowY; y <= highY; y++) {
          if (isSolid(bx + dx, y, bz + dz)) return true;
        }
      }
    }
    return false;
  }

  // Keep a crossing body over the landing island. The void is for stepping off
  // the side, never for a flip that was aimed at the other island.
  function leashToIsle(x, z) {
    const e = (x / LEASH_RIM.x) ** 2 + (z / LEASH_RIM.z) ** 2;
    if (e <= 1) return { x, z };
    const shrink = 1 / Math.sqrt(e);
    return { x: x * shrink, z: z * shrink };
  }

  function cellsOfType(type) {
    const found = [];
    for (const [key, value] of cells) {
      if (value === type) found.push(unpackCell(key));
    }
    return found;
  }

  // The sunny isle's surface top at a column, for placing things by ground.
  function sunnySurfaceY(x, z) {
    for (let y = SUNNY_FEET_Y + 8; y >= SUNNY_FEET_Y - 1; y--) {
      if (isSolid(Math.floor(x), y, Math.floor(z))) return y + 1;
    }
    return SUNNY_FEET_Y;
  }

  regenerate();

  return {
    cells,
    seamCrystals,
    get,
    put,
    isSolid,
    regenerate,
    islandNear,
    leashToIsle,
    cellsOfType,
    sunnySurfaceY,
    get blockCount() {
      return cells.size;
    },
  };
}
