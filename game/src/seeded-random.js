// Deterministic randomness for world generation.
//
// The isles must come out identical on every restart, so nothing here touches
// Math.random. A counter-based hash gives a repeatable stream, and a second hash
// gives a stable value for any single cell, which is what scatters beaches and
// stone seams without storing a table of choices.

// A small fast hash of a 32-bit integer (the lowbias32 mixer).
function mix32(value) {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

// A repeatable sequence of fractions in [0, 1). Each call advances a private
// counter, so two generators made with the same seed stay in step.
export function createRandom(seed) {
  let counter = 0;
  const base = mix32(seed >>> 0);
  return function next() {
    counter += 1;
    return mix32(base + Math.imul(counter, 0x9e3779b1)) / 4294967296;
  };
}

// A stable fraction in [0, 1) for one integer cell and an optional salt, so a
// cell can answer several independent questions (beach? seam? sparkle?).
export function cellNoise(x, z, salt = 0) {
  const px = Math.imul(x | 0, 0x27d4eb2d);
  const pz = Math.imul(z | 0, 0x165667b1);
  const ps = Math.imul(salt | 0, 0x9e3779b1);
  return mix32(px ^ pz ^ ps) / 4294967296;
}
