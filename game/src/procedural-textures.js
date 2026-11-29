// The game's art is painted at load time into 2D canvases and handed to three.js
// as textures. Nothing is downloaded: one 16 px tile per material is laid out in
// a horizontal strip, sampled with nearest-neighbour filtering for a chunky
// hand-drawn look, and two tiny helper canvases supply the soft glow sprite and
// standalone tiles.
//
// Every painter is deterministic (it draws from a seeded stream), so the same
// isles look the same on every visit.

import * as THREE from 'three';
import { TILE_NAMES, TILE_COLUMN } from './block-catalog.js';
import { createRandom } from './seeded-random.js';

const TILE = 16;

function paintBase(ctx, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, TILE, TILE);
}

function stipple(ctx, rng, palette, count, maxDot = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.globalAlpha = 0.28 + rng() * 0.62;
    const dot = 1 + Math.floor(rng() * maxDot);
    ctx.fillRect(Math.floor(rng() * TILE), Math.floor(rng() * TILE), dot, dot);
  }
  ctx.globalAlpha = 1;
}

function dots(ctx, rng, colour, count, size = 2) {
  ctx.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    ctx.fillRect(Math.floor(rng() * (TILE - size)), Math.floor(rng() * (TILE - size)), size, size);
  }
}

// One painter per tile. Each draws a 16 x 16 swatch; the caller clips.
const PAINTERS = {
  turfTop(ctx, rng) {
    paintBase(ctx, '#67c24a');
    stipple(ctx, rng, ['#55a93a', '#7fd85b', '#479331', '#9ae374', '#70c94f'], 180, 2);
    // Short blades of grass keep the tile from reading as flat noise.
    ctx.strokeStyle = 'rgba(36, 92, 29, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const x = Math.floor(rng() * TILE) + 0.5;
      const y = Math.floor(rng() * TILE) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 2.5);
      ctx.stroke();
    }
  },

  turfEdge(ctx, rng) {
    paintBase(ctx, '#8b6140');
    stipple(ctx, rng, ['#77512f', '#a1734b', '#68462a', '#b2855d'], 150, 2);
    // Grass hangs over the top edge with a ragged fringe.
    ctx.fillStyle = '#67c24a';
    ctx.fillRect(0, 0, TILE, 4);
    for (let x = 0; x < TILE; x++) {
      const depth = 4 + Math.floor(rng() * 4);
      ctx.fillStyle = rng() > 0.45 ? '#67c24a' : '#55a93a';
      ctx.fillRect(x, 4, 1, depth - 4);
    }
  },

  soil(ctx, rng) {
    paintBase(ctx, '#8b6140');
    stipple(ctx, rng, ['#77512f', '#a1734b', '#68462a', '#b2855d'], 190, 2);
    dots(ctx, rng, 'rgba(122, 108, 98, 0.5)', 6);
  },

  rock(ctx, rng) {
    paintBase(ctx, '#979daa');
    stipple(ctx, rng, ['#868c98', '#a9afbb', '#7a808c', '#bcc2cc'], 200, 2);
    // A few crooked cracks.
    ctx.strokeStyle = 'rgba(70, 76, 86, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      let x = Math.floor(rng() * TILE) + 0.5;
      let y = Math.floor(rng() * TILE) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let step = 0; step < 3; step++) {
        x += Math.floor(rng() * 5) - 2;
        y += Math.floor(rng() * 5) - 1;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  },

  bark(ctx, rng) {
    paintBase(ctx, '#7b5533');
    stipple(ctx, rng, ['#684425', '#8e6539', '#5c3b1f'], 120, 2);
    for (let x = 1; x < TILE; x += 4) {
      ctx.fillStyle = 'rgba(47, 29, 14, 0.42)';
      ctx.fillRect(x, 0, 1, TILE);
      ctx.fillStyle = 'rgba(160, 120, 78, 0.32)';
      ctx.fillRect(x + 2, 0, 1, TILE);
    }
  },

  heart(ctx, rng) {
    paintBase(ctx, '#b08652');
    stipple(ctx, rng, ['#94703f', '#c8a06a'], 80, 1);
    ctx.strokeStyle = 'rgba(92, 62, 32, 0.7)';
    for (let radius = 2; radius <= 7; radius += 2) {
      ctx.beginPath();
      ctx.arc(8, 8, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#6d4a2b';
    ctx.fillRect(7, 7, 2, 2);
  },

  canopy(ctx, rng) {
    paintBase(ctx, '#357f38');
    stipple(ctx, rng, ['#276b29', '#429e47', '#1e5c21', '#5db060', '#4a9c4e'], 240, 2);
    dots(ctx, rng, 'rgba(13, 50, 17, 0.4)', 10);
  },

  grit(ctx, rng) {
    paintBase(ctx, '#e7d69b');
    stipple(ctx, rng, ['#d8c482', '#f5e8b3', '#ceb976', '#fbf1c9'], 210, 1);
    dots(ctx, rng, 'rgba(180, 160, 104, 0.5)', 8, 1);
  },

  vapour(ctx, rng) {
    paintBase(ctx, '#f8fcff');
    stipple(ctx, rng, ['#e9f2fc', '#ddebf9', '#ffffff', '#d1e2f5'], 110, 3);
    dots(ctx, rng, 'rgba(196, 216, 238, 0.45)', 5, 3);
  },

  shard(ctx, rng) {
    paintBase(ctx, '#32164f');
    // Four gem facets, three violet and one teal, so one tile reads as a small
    // cluster of glowing crystals from any side.
    const facets = [
      ['#c98bff', 1, 2, 7, 7],
      ['#8a4ce0', 8, 1, 7, 6],
      ['#63f5e1', 3, 8, 5, 6],
      ['#a86cf7', 9, 6, 6, 8],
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
    stipple(ctx, rng, ['#edd4ff', '#a5fff2', '#7438b5'], 26, 1);
  },
};

function paintTileInto(ctx, name, seed) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, TILE, TILE);
  ctx.clip();
  const painter = PAINTERS[name] ?? PAINTERS.rock;
  painter(ctx, createRandom(seed));
  ctx.restore();
}

function crispTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

// The horizontal strip every terrain face samples, plus a helper that maps a
// tile name to its slice of the strip in UV space.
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
    paintTileInto(ctx, name, 6100 + column * 977);
    ctx.restore();
  });

  const texture = crispTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  const slice = (name) => {
    // Inset the UV slice by a hair: at nearest filtering this avoids sampling a
    // neighbouring tile on a face whose texture coordinate lands on the seam.
    const column = TILE_COLUMN.get(name) ?? 0;
    const inset = 0.0008;
    return { left: column / columns + inset, right: (column + 1) / columns - inset };
  };

  return { texture, columns, slice };
}

// One tile on its own, for meshes that are not the terrain (the crystal cubes).
export function paintTile(name) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  paintTileInto(ctx, name, 31_001 + TILE_NAMES.indexOf(name));
  return crispTexture(canvas);
}

// A soft radial blob: the sun disc, the beacon halo and the crystal bloom.
export function paintGlow() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 252, 236, 1)');
  gradient.addColorStop(0.4, 'rgba(255, 240, 200, 0.55)');
  gradient.addColorStop(1, 'rgba(255, 220, 150, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
