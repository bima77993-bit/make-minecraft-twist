// Every surface in Skyflip Isles is painted into a canvas at load time: one
// 16 px tile per material laid out in a single horizontal strip and sampled
// nearest-neighbour. No image files, no requests, and a deliberately chunky
// hand-made look.

import * as THREE from 'three';
import { TILE_NAMES, TILE_COLUMN } from './block-catalog.js';
import { createRandom } from './seeded-random.js';

const TILE = 16;

function fill(ctx, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, TILE, TILE);
}

function speckle(ctx, rng, colours, count, largest = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colours[Math.floor(rng() * colours.length)];
    ctx.globalAlpha = 0.3 + rng() * 0.65;
    const size = 1 + Math.floor(rng() * largest);
    ctx.fillRect(Math.floor(rng() * TILE), Math.floor(rng() * TILE), size, size);
  }
  ctx.globalAlpha = 1;
}

function flecks(ctx, rng, colour, count, size = 2) {
  ctx.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    ctx.fillRect(Math.floor(rng() * (TILE - size)), Math.floor(rng() * (TILE - size)), size, size);
  }
}

// One painter per tile, each drawing inside a clipped 16 px cell.
const PAINTERS = {
  turfTop(ctx, rng) {
    fill(ctx, '#66bd45');
    speckle(ctx, rng, ['#54a536', '#7cd156', '#468f2c', '#95dd6a'], 170, 2);
    ctx.strokeStyle = 'rgba(38,94,30,.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(rng() * TILE);
      const y = Math.floor(rng() * TILE);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y + 0.5);
      ctx.lineTo(x + 0.5, y + 2.5);
      ctx.stroke();
    }
  },

  turfEdge(ctx, rng) {
    fill(ctx, '#8d6240');
    speckle(ctx, rng, ['#79522f', '#a2744c', '#6a472a', '#b3855c'], 150, 2);
    // Grass spilling over the top edge, ragged at the bottom.
    ctx.fillStyle = '#66bd45';
    ctx.fillRect(0, 0, TILE, 4);
    for (let x = 0; x < TILE; x++) {
      const depth = 4 + Math.floor(rng() * 4);
      ctx.fillStyle = rng() > 0.45 ? '#66bd45' : '#54a536';
      ctx.fillRect(x, 4, 1, depth - 4);
    }
  },

  soil(ctx, rng) {
    fill(ctx, '#8d6240');
    speckle(ctx, rng, ['#79522f', '#a2744c', '#6a472a', '#b3855c'], 190, 2);
    flecks(ctx, rng, 'rgba(126,112,102,.5)', 6);
  },

  rock(ctx, rng) {
    fill(ctx, '#9298a2');
    speckle(ctx, rng, ['#828892', '#a4aab4', '#767c86', '#b7bdc6'], 200, 2);
    ctx.strokeStyle = 'rgba(72,77,86,.55)';
    for (let i = 0; i < 3; i++) {
      let x = Math.floor(rng() * TILE);
      let y = Math.floor(rng() * TILE);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y + 0.5);
      for (let step = 0; step < 3; step++) {
        x += Math.floor(rng() * 5) - 2;
        y += Math.floor(rng() * 5) - 1;
        ctx.lineTo(x + 0.5, y + 0.5);
      }
      ctx.stroke();
    }
  },

  bark(ctx, rng) {
    fill(ctx, '#7b5533');
    speckle(ctx, rng, ['#684425', '#8e6539', '#5c3b1f'], 120, 2);
    for (let x = 1; x < TILE; x += 4) {
      ctx.fillStyle = 'rgba(48,30,15,.4)';
      ctx.fillRect(x, 0, 1, TILE);
      ctx.fillStyle = 'rgba(158,118,76,.3)';
      ctx.fillRect(x + 2, 0, 1, TILE);
    }
  },

  heart(ctx, rng) {
    fill(ctx, '#b08652');
    speckle(ctx, rng, ['#94703f', '#c8a06a'], 80, 1);
    ctx.strokeStyle = 'rgba(92,62,32,.7)';
    for (let radius = 2; radius <= 7; radius += 2) {
      ctx.beginPath();
      ctx.arc(8, 8, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#6d4a2b';
    ctx.fillRect(7, 7, 2, 2);
  },

  canopy(ctx, rng) {
    fill(ctx, '#317f35');
    speckle(ctx, rng, ['#276b29', '#429e47', '#1e5c21', '#5db060', '#4a9c4e'], 240, 2);
    flecks(ctx, rng, 'rgba(14,52,18,.4)', 10);
  },

  grit(ctx, rng) {
    fill(ctx, '#e3d193');
    speckle(ctx, rng, ['#d5c07c', '#f2e4ad', '#cbb673', '#f8eec2'], 210, 1);
    flecks(ctx, rng, 'rgba(182,162,106,.5)', 8, 1);
  },

  vapour(ctx, rng) {
    fill(ctx, '#f8fcff');
    speckle(ctx, rng, ['#e9f2fc', '#ddebf9', '#ffffff', '#d1e2f5'], 110, 3);
    flecks(ctx, rng, 'rgba(196,216,238,.45)', 5, 3);
  },

  shard(ctx, rng) {
    fill(ctx, '#3a1c5e');
    // Four facets, two violet and one teal, so a single tile reads as a cluster
    // of glowing gems from any side.
    const facets = [
      ['#b97cff', 1, 2, 7, 7],
      ['#7c42d2', 8, 1, 7, 6],
      ['#5cebd8', 3, 8, 5, 6],
      ['#9b60ef', 9, 6, 6, 8],
    ];
    for (const [colour, x, y, w, h] of facets) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
      ctx.fill();
    }
    speckle(ctx, rng, ['#e0c4ff', '#96fff0', '#6b2fa9'], 26, 1);
  },
};

function paintCell(ctx, name, seed) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, TILE, TILE);
  ctx.clip();
  (PAINTERS[name] ?? PAINTERS.rock)(ctx, createRandom(seed));
  ctx.restore();
}

// The strip every terrain face samples, plus a lookup from a tile name to its
// slice of the strip in UV space.
export function paintAtlas() {
  const columns = TILE_NAMES.length;
  const canvas = document.createElement('canvas');
  canvas.width = columns * TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  TILE_NAMES.forEach((name, column) => {
    ctx.save();
    ctx.translate(column * TILE, 0);
    paintCell(ctx, name, 6100 + column * 977);
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const slice = (name) => {
    const column = TILE_COLUMN.get(name) ?? 0;
    return { left: column / columns, right: (column + 1) / columns };
  };

  return { texture, columns, slice };
}

// A single tile on its own, for meshes outside the terrain atlas; the glowing
// crystals are drawn as separate cubes with this.
export function paintTile(name) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  paintCell(ctx, name, 31_001 + TILE_NAMES.indexOf(name));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

// A soft round blob for the sun disc, the beacon halo and the crystal bloom.
export function paintGlow() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,252,236,1)');
  gradient.addColorStop(0.4, 'rgba(255,240,200,0.55)');
  gradient.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
