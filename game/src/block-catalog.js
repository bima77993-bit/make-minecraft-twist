// The eight materials of Skyflip Isles, their hotbar order, their colours and
// the atlas tile each face direction paints. This file owns no pixels and draws
// nothing: procedural-textures.js paints the art, voxel-mesh.js asks here which
// tile a face needs.
//
// The inverted isle reuses these same eight materials. Its violet and teal
// palette comes from a per-vertex tint in the mesher, so mining below the gap
// still yields ordinary grass, dirt and stone.

export const AIR = 0;

export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const SAND = 6;
export const CRYSTAL = 7;
export const CLOUD = 8;

// A ground material is one the player can stand on and the decay threat may
// take. Leaves, trunks and clouds are deliberately excluded.
export const GROUND_TYPES = new Set([GRASS, DIRT, STONE, SAND]);

// The painted atlas is one horizontal strip of 16 px tiles, in this order.
export const TILE_NAMES = [
  'turfTop',
  'turfEdge',
  'soil',
  'rock',
  'bark',
  'heart',
  'canopy',
  'grit',
  'vapour',
  'shard',
];

export const TILE_COLUMN = new Map(TILE_NAMES.map((name, index) => [name, index]));

// Indexed by block id, so index 0 is air. `top`, `side` and `under` name the
// tiles for the three face orientations; `uniform` covers materials whose every
// face is the same tile.
export const BLOCK_TYPES = [
  null,
  // Grass: the underside is turf too. On the inverted isle that face is the
  // surface the player walks on, and it should still read as a meadow.
  { label: 'Grass', swatch: '#5fbc45', top: 'turfTop', side: 'turfEdge', under: 'turfTop' },
  { label: 'Dirt', swatch: '#95643c', uniform: 'soil' },
  { label: 'Stone', swatch: '#9aa1ad', uniform: 'rock' },
  { label: 'Wood', swatch: '#8d5c30', top: 'heart', side: 'bark', under: 'heart' },
  { label: 'Leaves', swatch: '#3f9147', uniform: 'canopy' },
  { label: 'Sand', swatch: '#eedb9c', uniform: 'grit' },
  { label: 'Sky Crystal', swatch: '#b57cff', uniform: 'shard' },
  { label: 'Cloud', swatch: '#f4f9ff', uniform: 'vapour' },
];

// Hotbar slots, keys 1 to 8, in this order.
export const HOTBAR_TYPES = [GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, CLOUD];

// The tile one face shows, given the face's outward vertical normal.
export function tileFor(type, normalY) {
  const block = BLOCK_TYPES[type];
  if (!block) return 'rock';
  if (block.uniform) return block.uniform;
  if (normalY > 0) return block.top;
  if (normalY < 0) return block.under;
  return block.side;
}

export function labelOf(type) {
  const block = BLOCK_TYPES[type];
  return block ? block.label : 'Air';
}

// The hotbar slot (0-7) a material occupies, or -1 for air and unknown ids.
export function hotbarSlot(type) {
  return HOTBAR_TYPES.indexOf(type);
}

// A fresh inventory with every hotbar material at zero.
export function emptyPack() {
  const pack = {};
  for (const type of HOTBAR_TYPES) pack[type] = 0;
  return pack;
}
