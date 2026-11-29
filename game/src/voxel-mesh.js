// Turns the block map into drawable geometry: one mesh holding every exposed
// terrain face, plus the centres of the crystal blocks for the stage to draw as
// glowing cubes. Only faces that touch air are emitted, so a whole island costs
// a few thousand triangles instead of one cube per block.
//
// Each vertex also carries a tint. Blocks below the crossing plane are pushed
// toward violet and teal, which is what gives the inverted isle its own palette
// while the eight mineable materials stay exactly the same.

import * as THREE from 'three';
import { CRYSTAL, tileFor } from './block-catalog.js';
import { unpackCell } from './island-world.js';
import { FLIP_PLANE_Y } from './settings.js';

// One quad per face direction. `normal` points out of the block; `u` and `v`
// are the quad's edge axes, and u x v runs along the normal, which keeps the
// winding counter-clockwise when seen from outside.
const FACES = [
  { normal: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], corner: [1, 0, 1] },
  { normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], corner: [0, 0, 0] },
  { normal: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], corner: [0, 1, 1] },
  { normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], corner: [0, 0, 0] },
  { normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], corner: [0, 0, 1] },
  { normal: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0], corner: [1, 0, 0] },
];

const CORNER_U = [0, 1, 1, 0];
const CORNER_V = [0, 0, 1, 1];

// Multipliers for the lower island. They work in linear space, where the
// painted tiles are green-dominated, so green has to drop to reach violet.
// Values above 1 lift a channel instead of only dimming; the greens are kept
// higher than a pure dye would need so the underside never disappears into the
// dark when the sun is overhead.
const SHADOW_TINT = {
  1: [1.0, 0.3, 2.0],    // grass: violet meadow
  2: [1.0, 0.34, 1.5],   // dirt: plum
  3: [0.34, 0.95, 1.4],  // stone: teal
  4: [0.85, 0.62, 1.6],  // wood: dusky lavender
  5: [0.9, 0.28, 1.7],   // leaves: deep violet
  6: [0.7, 0.55, 1.65],  // sand: pale lilac
  8: [0.85, 0.95, 1.3],  // cloud: cool white
};

const SUNLIT = [1, 1, 1];
const SHADOW_DEFAULT = [0.8, 0.7, 1.45];

function tintFor(type, belowPlane) {
  if (!belowPlane) return SUNLIT;
  return SHADOW_TINT[type] ?? SHADOW_DEFAULT;
}

export function buildTerrainGeometry(world, atlas) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (const [packed, type] of world.cells) {
    // Crystals are drawn as separate glowing cubes, not as terrain.
    if (type === CRYSTAL) continue;
    const { x, y, z } = unpackCell(packed);
    const tint = tintFor(type, y < FLIP_PLANE_Y);

    for (const face of FACES) {
      const [nx, ny, nz] = face.normal;
      if (world.isSolid(x + nx, y + ny, z + nz)) continue;

      const slice = atlas.slice(tileFor(type, ny));
      const start = positions.length / 3;

      for (let corner = 0; corner < 4; corner++) {
        const cu = CORNER_U[corner];
        const cv = CORNER_V[corner];
        positions.push(
          x + face.corner[0] + face.u[0] * cu + face.v[0] * cv,
          y + face.corner[1] + face.u[1] * cu + face.v[1] * cv,
          z + face.corner[2] + face.u[2] * cu + face.v[2] * cv,
        );
        normals.push(nx, ny, nz);
        uvs.push(cu ? slice.right : slice.left, cv);
        colors.push(tint[0], tint[1], tint[2]);
      }

      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// Centre points of every crystal block in the world, mined or placed alike.
export function crystalCentres(world) {
  const centres = [];
  for (const [packed, type] of world.cells) {
    if (type !== CRYSTAL) continue;
    const { x, y, z } = unpackCell(packed);
    centres.push([x + 0.5, y + 0.5, z + 0.5]);
  }
  return centres;
}
