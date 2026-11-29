// The voxel world: two islands hanging in the sky, cut from one wavy outline.
// Block ids live in a Map keyed by a packed cell, so lookups are cheap and a
// restart is one clear().
//
// The sunny isle is a meadow with trees, a ring of beach sand at its rim and a
// stone apron for the beacon. The inverted isle below is the same footprint
// turned over: grass on its underside (the surface a flipped player walks on),
// dirt, a thick stone core, and a seam of Sky Crystal that exists nowhere else.
//
// This module also owns the world-side half of the decay threat: which ground
// cells are under a player, whether a column may be taken, and how a column is
// removed from both islands at once so a fall through it reaches the void.

import {
  GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, CLOUD, AIR,
  GROUND_TYPES,
} from './block-catalog.js';
import {
  ISLE_RIM, LEASH_RIM, LANDING_TOLERANCE, SUNNY_FEET_Y, SHADOW_FEET_Y,
  BEACON, WELCOME_GEM, WORLD_SEED, DECAY,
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
// coordinates, both islands have exactly the same footprint, which is what
// guarantees ground under a fall from either edge.
export function rimScore(x, z) {
  const nx = x / ISLE_RIM.x;
  const nz = z / ISLE_RIM.z;
  const wave = 0.075 * Math.sin(x * 0.83 + z * 1.27)
    + 0.05 * Math.cos(x * 1.51 - z * 0.61);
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
  { x: -3, z: -3 },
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
  { x: -4, z: 4 },
];

// The two directions a column can be dug from: away from the sunny face and
// away from the inverted face.
const PULLS = [1, -1];

export function createWorld() {
  const cells = new Map();
  // Cells the generator filled with crystal, so a mined or touched one counts
  // toward the goal exactly once and a crystal placed from the hotbar never
  // does.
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
  // away from the walking side. The slab is deliberately thin (grass, dirt and
  // stone) so the two islands read as two separate plates with open sky between
  // them instead of one fused mound.
  function laySlab(surfaceCellY, step) {
    for (let x = -24; x <= 24; x += 1) {
      for (let z = -23; z <= 23; z += 1) {
        const rim = rimScore(x, z);
        if (rim > 1) continue;
        put(x, surfaceCellY, z, GRASS);
        put(x, surfaceCellY + step, z, DIRT);
        // The outermost ring stays two cells thick; that step lets the stone
        // band show between the meadow and the drop.
        if (rim < 0.9) put(x, surfaceCellY + step * 2, z, STONE);
      }
    }
  }

  function growTree(tx, tz, baseY) {
    const trunk = 4;
    for (let h = 1; h <= trunk; h += 1) put(tx, baseY + h, tz, WOOD);
    const crown = baseY + trunk - 1;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dy = -1; dy <= 2; dy += 1) {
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
    // Two small solid cloud platforms in the gap, for building out from. They
    // sit just off the rim so stepping onto one is a deliberate detour.
    for (const [cx, cz] of [[-26, -21], [24, 17]]) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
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
    for (let x = -22; x <= 22; x += 1) {
      for (let z = -21; z <= 21; z += 1) {
        const rim = rimScore(x, z);
        if (rim < 0.58 || rim > 1) continue;
        if (cellNoise(x, z, 17) > 0.55) continue;
        if (get(x, SUNNY_FEET_Y - 1, z) === GRASS) put(x, SUNNY_FEET_Y - 1, z, SAND);
      }
    }

    // A stone apron so the beacon can be spotted from across the meadow.
    for (let x = BEACON.x - 2; x <= BEACON.x + 2; x += 1) {
      for (let z = BEACON.z - 2; z <= BEACON.z + 2; z += 1) {
        if (isSolid(x, SUNNY_FEET_Y - 1, z)) put(x, SUNNY_FEET_Y - 1, z, STONE);
      }
    }

    for (const tree of TREES) {
      if (get(tree.x, SUNNY_FEET_Y - 1, tree.z) === GRASS) {
        growTree(tree.x, tree.z, SUNNY_FEET_Y - 1);
      }
    }

    scatterCloudPlatforms(rng);

    // The crystal seam: visible gems along the inverted isle's walking surface,
    // each with a few more crystals set back into the rock.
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

    // Crystals in the outer rock band, where they show on the cliff faces as
    // gems in the stone. These count like any other natural crystal.
    for (let x = -22; x <= 22; x += 1) {
      for (let z = -21; z <= 21; z += 1) {
        const rim = rimScore(x, z);
        if (rim < 0.7 || rim > 0.97) continue;
        if (cellNoise(x, z, 91) > 0.1) continue;
        const y = SHADOW_FEET_Y + 2;
        if (get(x, y, z) === STONE) {
          put(x, y, z, CRYSTAL);
          seamCrystals.add(packCell(x, y, z));
        }
      }
    }

    // The welcome gem. It sits on the inverted isle's walking face in the
    // column a player who never touches a key falls through at the first
    // scheduled flip, so the first gem of the run is also the first lesson.
    put(WELCOME_GEM.x, SHADOW_FEET_Y, WELCOME_GEM.z, CRYSTAL);
    seamCrystals.add(packCell(WELCOME_GEM.x, SHADOW_FEET_Y, WELCOME_GEM.z));
  }

  // The ground cell a body standing at this column rests on, on the requested
  // island. GROUND_TYPES excludes trunks, leaves, clouds and crystals: a decay
  // column is a piece of walkable ground, not a tree or the goal itself.
  function surfaceCell(x, z, pull) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (pull > 0) {
      for (let y = 3; y >= -4; y -= 1) {
        const type = get(bx, y, bz);
        if (GROUND_TYPES.has(type)) return { x: bx, y, z: bz, type };
      }
      return null;
    }
    for (let y = -17; y <= -9; y += 1) {
      const type = get(bx, y, bz);
      if (GROUND_TYPES.has(type)) return { x: bx, y, z: bz, type };
    }
    return null;
  }

  // The cells a column would lose: from its walking face three cells into the
  // rock, away from the player's feet.
  function columnCells(x, z, pull, depth = DECAY.depth) {
    const surface = surfaceCell(x, z, pull);
    if (!surface) return [];
    const step = pull > 0 ? -1 : 1;
    const list = [];
    for (let i = 0; i < depth; i += 1) {
      const y = surface.y + step * i;
      const type = get(x, y, z);
      if (type !== AIR) list.push({ x, y, z, type });
    }
    return list;
  }

  // May the decay threat take this column? It must hold ground on both islands,
  // must not contain a crystal (the goal is never destroyed by the hazard), a
  // trunk or a leaf, and must stay clear of the beacon apron. Both columns are
  // checked because a shaft is cut through both islands.
  function columnIsSafe(x, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (Math.hypot(bx + 0.5 - BEACON.x, bz + 0.5 - BEACON.z) < 3.2) return false;

    for (const pull of PULLS) {
      const surface = surfaceCell(bx, bz, pull);
      if (!surface) return false;
      const step = pull > 0 ? -1 : 1;
      let solid = 0;
      for (let i = 0; i < DECAY.depth; i += 1) {
        const type = get(bx, surface.y + step * i, bz);
        if (type === AIR) continue;
        if (type === CRYSTAL || type === WOOD || type === LEAVES || type === CLOUD) return false;
        solid += 1;
      }
      if (solid < 2) return false;

      // Keep trees standing: a trunk or canopy just above the sunny ground
      // makes the column a bad choice.
      if (pull > 0) {
        for (let dy = 1; dy <= 6; dy += 1) {
          const type = get(bx, surface.y + dy, bz);
          if (type === WOOD || type === LEAVES) return false;
        }
      }
    }
    return true;
  }

  // Remove the column from BOTH islands. The two islands share a footprint, so
  // this leaves a clean shaft from one sky to the other; a player standing on
  // it is not caught by the flip portal and falls into the void.
  function collapseColumn(x, z) {
    const removed = [];
    for (const pull of PULLS) {
      const surface = surfaceCell(x, z, pull);
      if (!surface) continue;
      const step = pull > 0 ? -1 : 1;
      for (let i = 0; i < DECAY.depth; i += 1) {
        const y = surface.y + step * i;
        const type = get(x, y, z);
        if (type === AIR) continue;
        if (type === CRYSTAL) break;
        put(x, y, z, AIR);
        removed.push({ x, y, z, type });
      }
    }
    return removed;
  }

  // The cell the body at this column is standing on, for deciding whether a
  // collapse actually took the floor from under it.
  function findSupportCell(px, pz, pull) {
    return surfaceCell(px, pz, pull);
  }

  // A column on the destination island with ground to land on. The portal and
  // the scheduled flip use this so a shaft opened by the decay threat never
  // swallows an otherwise fair crossing.
  function findLanding(x, z, pull) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (surfaceCell(bx, bz, pull)) return { x: bx + 0.5, z: bz + 0.5 };

    for (let r = 1; r <= 9; r += 1) {
      const samples = Math.max(8, r * 8);
      for (let i = 0; i < samples; i += 1) {
        const angle = (i / samples) * Math.PI * 2;
        const cx = Math.round(bx + Math.cos(angle) * r);
        const cz = Math.round(bz + Math.sin(angle) * r);
        if (surfaceCell(cx, cz, pull)) return { x: cx + 0.5, z: cz + 0.5 };
      }
    }
    return { x: bx + 0.5, z: bz + 0.5 };
  }

  // Is the destination island's rock present near this column? Used by the
  // crossing rule to decide whether the fall has an island under it at all.
  function islandNear(x, z, lowY, highY, tolerance = LANDING_TOLERANCE) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    for (let dx = -tolerance; dx <= tolerance; dx += 1) {
      for (let dz = -tolerance; dz <= tolerance; dz += 1) {
        for (let y = lowY; y <= highY; y += 1) {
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

  // A crystal is visible to the touch only when at least one face looks into
  // open air; a gem buried in the rock still has to be mined.
  function isExposed(x, y, z) {
    return get(x + 1, y, z) === AIR || get(x - 1, y, z) === AIR
      || get(x, y + 1, z) === AIR || get(x, y - 1, z) === AIR
      || get(x, y, z + 1) === AIR || get(x, y, z - 1) === AIR;
  }

  // Rebuild the spawn column on the sunny isle. The decay threat may have taken
  // it during a run; a respawn must never drop the player straight back into a
  // shaft.
  function restoreSpawnColumn(x, z) {
    if (rimScore(x, z) > 0.95) return false;
    let changed = false;
    for (let y = 0; y >= -2; y -= 1) {
      if (isSolid(x, y, z)) continue;
      put(x, y, z, y === 0 ? GRASS : y === -1 ? DIRT : STONE);
      changed = true;
    }
    return changed;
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
    for (let y = SUNNY_FEET_Y + 8; y >= SUNNY_FEET_Y - 1; y -= 1) {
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
    surfaceCell,
    columnCells,
    columnIsSafe,
    collapseColumn,
    findSupportCell,
    findLanding,
    islandNear,
    leashToIsle,
    isExposed,
    restoreSpawnColumn,
    cellsOfType,
    sunnySurfaceY,
    get blockCount() {
      return cells.size;
    },
  };
}
