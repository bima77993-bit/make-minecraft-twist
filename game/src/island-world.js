// The voxel world: two sky isles cut from one shared outline, with trees, sand,
// a stone apron for the beacon, drifting cloud slabs and a Sky Crystal seam that
// only the underside holds. Blocks live in a Map from a packed integer cell to a
// block id, which keeps lookups cheap and a restart to a single clear().

import {
  GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, CLOUD, AIR,
} from './block-catalog.js';
import {
  ISLE_RIM, LEASH_RIM, LANDING_TOLERANCE, SUNNY_FEET_Y, SHADOW_FEET_Y,
  BEACON, WORLD_SEED,
} from './settings.js';
import { createRandom, cellNoise } from './seeded-random.js';

// Cells stay small: 7 bits per axis, biased so negative coordinates pack too.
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

// The shared rim, as a signed score: negative inside, positive outside. The wave
// term makes the silhouette ragged, and because it depends only on the cell, both
// isles get the very same footprint.
export function rimScore(x, z) {
  const nx = x / ISLE_RIM.x;
  const nz = z / ISLE_RIM.z;
  const wave = 0.07 * Math.sin(x * 1.13 + z * 1.71) + 0.05 * Math.cos(x * 1.93 - z * 0.77);
  return nx * nx + nz * nz - wave;
}

const SUNNY_TREES = [
  { x: -4, z: -4 },
  { x: 3, z: 6 },
  { x: -7, z: 3 },
];

const SUNNY_SAND = [
  [-6, 5], [-5, 5], [-6, 6],
  [8, 4], [9, 4], [8, 5],
  [-9, -3], [-9, -2],
];

// Seven crystals sit in the underside with a bottom face on the walking surface;
// three more are buried deeper in the rock.
const EXPOSED_CRYSTALS = [
  [-3, 2], [-3, 3], [4, -3], [4, -4], [1, 7], [1, 8],
  [-6, -5], [7, 4], [-8, -2], [2, -8],
];
const BURIED_CRYSTALS = [
  [5, 1, -11], [-1, -4, -11], [-5, 3, -10],
];

export function createWorld() {
  const cells = new Map();
  // Packed keys the landscape placed, so a mined crystal counts toward the goal
  // exactly once and one placed from the hotbar never does.
  const seamCrystals = new Set();

  const get = (x, y, z) => cells.get(packCell(x, y, z)) ?? AIR;
  const isSolid = (x, y, z) => cells.has(packCell(x, y, z));

  function put(x, y, z, type) {
    const key = packCell(x, y, z);
    if (type === AIR) cells.delete(key);
    else cells.set(key, type);
  }

  // One isle slab. `surfaceCellY` is the cell whose walking face the feet touch:
  // the top face on the sunny isle, the bottom face on the upside-down one. The
  // rock always grows away from the walking side.
  function laySlab(surfaceCellY, downward) {
    const step = downward ? -1 : 1;
    for (let x = -14; x <= 14; x++) {
      for (let z = -14; z <= 14; z++) {
        const rim = rimScore(x, z);
        if (rim > 1) continue;
        put(x, surfaceCellY, z, GRASS);
        put(x, surfaceCellY + step, z, DIRT);
        put(x, surfaceCellY + step * 2, z, DIRT);
        // Thick core, medium shelf, thin rim: the silhouette tapers outward.
        const depth = rim < 0.55 ? 4 : rim < 0.85 ? 3 : 2;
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
          // Trim the four high corners so the crown reads as a dome.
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

  function scatterClouds(rng) {
    for (const [cx, cz] of [[-24, -20], [22, 15]]) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (Math.abs(dx) + Math.abs(dz) > 1 && rng() > 0.55) continue;
          put(cx + dx, -8, cz + dz, CLOUD);
        }
      }
    }
  }

  function regenerate() {
    cells.clear();
    seamCrystals.clear();
    const rng = createRandom(WORLD_SEED);

    laySlab(SUNNY_FEET_Y - 1, true); // cells 0, -1, -2 ... rock below
    laySlab(SHADOW_FEET_Y, false); // cells -14, -13, -12 ... rock above

    for (const [x, z] of SUNNY_SAND) {
      if (get(x, SUNNY_FEET_Y - 1, z) === GRASS) put(x, SUNNY_FEET_Y - 1, z, SAND);
    }

    // A stone apron so the beacon can be spotted from across the isle.
    for (let x = BEACON.x - 2; x <= BEACON.x + 2; x++) {
      for (let z = BEACON.z - 2; z <= BEACON.z + 2; z++) {
        if (isSolid(x, SUNNY_FEET_Y - 1, z)) put(x, SUNNY_FEET_Y - 1, z, STONE);
      }
    }

    for (const tree of SUNNY_TREES) {
      if (get(tree.x, SUNNY_FEET_Y - 1, tree.z) === GRASS) growTree(tree.x, tree.z, 0);
    }

    scatterClouds(rng);

    for (const [x, z] of EXPOSED_CRYSTALS) {
      put(x, SHADOW_FEET_Y, z, CRYSTAL);
      seamCrystals.add(packCell(x, SHADOW_FEET_Y, z));
    }
    for (const [x, z, y] of BURIED_CRYSTALS) {
      put(x, y, z, CRYSTAL);
      seamCrystals.add(packCell(x, y, z));
    }

    // Crystals in the outer rock shelf, where they show on the cliff face as
    // gems in the stone. They are real blocks and count like the rest.
    for (let x = -12; x <= 12; x++) {
      for (let z = -12; z <= 12; z++) {
        const rim = rimScore(x, z);
        if (rim < 0.72 || rim > 0.95 || cellNoise(x, z, 91) > 0.06) continue;
        for (const y of [-11, -10]) {
          if (get(x, y, z) === STONE) {
            put(x, y, z, CRYSTAL);
            seamCrystals.add(packCell(x, y, z));
          }
        }
      }
    }

    // A little hidden sparkle deeper in the rock, out of the goal's reach, so the
    // underside reads as a seam rather than a handful of props.
    for (let i = 0; i < 14; i++) {
      const x = Math.round((cellNoise(i, 7, WORLD_SEED) - 0.5) * 16);
      const z = Math.round((cellNoise(7, i, WORLD_SEED) - 0.5) * 16);
      const y = -12 - Math.floor(cellNoise(i, i + 3, 5) * 2);
      if (rimScore(x, z) < 0.5 && !isSolid(x, y, z)) put(x, y, z, CRYSTAL);
    }
  }

  // Is the destination isle's rock present near this column? The flip is
  // forgiving by a few blocks, so a drifting fall still ends on ground.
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

  // Keep a transiting body over the landing isle: the void is for stepping off
  // the side, never for a flip that was aimed at the other isle.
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
    get blockCount() {
      return cells.size;
    },
  };
}
