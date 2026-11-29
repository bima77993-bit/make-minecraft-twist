// Turns the block map into two drawable things: one geometry holding every
// exposed terrain face, and a list of crystal centres the stage draws as glowing
// cubes. Only faces that touch air are emitted, so an isle costs a few thousand
// triangles instead of a cube per block.
//
// Terrain carries a per-vertex tint: blocks below the flip line are pushed
// toward violet and teal, which is what gives the upside-down isle its own
// palette without inventing extra block kinds (mining still yields the same
// eight materials).

import * as THREE from 'three';
import { CRYSTAL, tileFor } from './block-catalog.js';
import { unpackCell } from './island-world.js';
import { GAP_CENTRE_Y } from './settings.js';

// Each face: outward normal, the quad's two edge axes, and the corner it starts
// from. u x v points along the normal, keeping the winding counter-clockwise as
// seen from outside.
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

// The underside palette. These multiply the painted tiles, so the same grass,
// dirt and stone read as a dusky violet meadow and teal rock below the gap. The
// values stay near or below 1 so the tiles keep their speckle instead of
// saturating into flat colour under the underglow.
// These multiply in linear space, where the painted tiles are strongly green
// dominated, so the green channel has to be pulled down hard to reach violet;
// a gentle tint would only make the meadow olive.
function tintFor(type, shadowSide) {
  if (!shadowSide) return [1, 1, 1];
  if (type === 5) return [0.8, 0.14, 1.55]; // leaves: deep violet
  if (type === 1) return [0.95, 0.16, 1.9]; // grass: violet meadow
  if (type === 2) return [0.9, 0.24, 1.35]; // dirt: plum
  if (type === 3) return [0.2, 0.82, 1.3]; // stone: teal
  if (type === 6) return [0.55, 0.4, 1.5]; // sand: pale lilac
  return [0.7, 0.6, 1.3];
}

export function buildTerrainGeometry(world, atlas) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (const [packed, type] of world.cells) {
    if (type === CRYSTAL) continue;
    const { x, y, z } = unpackCell(packed);
    const tint = tintFor(type, y < GAP_CENTRE_Y);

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
