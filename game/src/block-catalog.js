// The eight materials a player can mine, carry and place, plus how a block
// face picks its tile from the painted atlas. Nothing here draws; the texture
// module owns the pixels and the mesher asks for a tile name per face normal.

export const AIR = 0;

export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const SAND = 6;
export const CRYSTAL = 7;
export const CLOUD = 8;

// These names are also the atlas columns, in this order.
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

export const TILE_COLUMN = new Map(TILE_NAMES.map((name, column) => [name, column]));

// Indexed by block id, so index 0 is air. Each entry carries the hotbar label,
// a DOM swatch, and the tile for each face direction.
export const BLOCK_TYPES = [
  null,
  // The underside uses the turf tile too: on the inverted isle that face is the
  // walking surface, so it should read as a meadow rather than bare soil.
  { label: 'Grass', swatch: '#63bd46', top: 'turfTop', side: 'turfEdge', under: 'turfTop' },
  { label: 'Dirt', swatch: '#95643c', uniform: 'soil' },
  { label: 'Stone', swatch: '#9aa1ad', uniform: 'rock' },
  { label: 'Wood', swatch: '#8d5c30', top: 'heart', side: 'bark', under: 'heart' },
  { label: 'Leaves', swatch: '#3f9147', uniform: 'canopy' },
  { label: 'Sand', swatch: '#eedb9c', uniform: 'grit' },
  { label: 'Sky Crystal', swatch: '#b57cff', uniform: 'shard' },
  { label: 'Cloud', swatch: '#f4f9ff', uniform: 'vapour' },
];

// Hotbar order, keys 1 to 8.
export const HOTBAR_TYPES = [GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, CLOUD];

// Which tile a face shows, given the face's outward vertical normal.
export function tileFor(type, ny) {
  const block = BLOCK_TYPES[type];
  if (!block) return 'rock';
  if (block.uniform) return block.uniform;
  if (ny > 0) return block.top;
  if (ny < 0) return block.under;
  return block.side;
}

export function labelOf(type) {
  const block = BLOCK_TYPES[type];
  return block ? block.label : 'Air';
}

// A fresh, empty pack keyed by block id.
export function emptyPack() {
  const pack = {};
  for (const type of HOTBAR_TYPES) pack[type] = 0;
  return pack;
}
