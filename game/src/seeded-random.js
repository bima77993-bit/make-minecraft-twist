// Deterministic randomness for world generation.
//
// The two islands must come out identical on every restart, so the generator
// never calls Math.random. A counter-based hash supplies a repeatable sequence,
// and a second hash answers a stable question for any single cell (is this a
// beach? a crystal?), which avoids storing a table of choices.

// The lowbias32 integer mixer: fast, avalanche-y, and identical everywhere.
function mix32(value) {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

// A repeatable stream of fractions in [0, 1). Two generators made with the same
// seed stay in step because both advance a private counter.
export function createRandom(seed) {
  let counter = 0;
  const base = mix32(seed >>> 0);
  return function next() {
    counter += 1;
    return mix32(base + Math.imul(counter, 0x9e3779b1)) / 4294967296;
  };
}

// One stable fraction in [0, 1) for an integer cell and an optional salt. The
// same cell can therefore answer several independent questions without any
// stored state: 0.12 might mean "beach", 0.9 "stone seam".
export function cellNoise(x, z, salt = 0) {
  const px = Math.imul(x | 0, 0x27d4eb2d);
  const pz = Math.imul(z | 0, 0x165667b1);
  const ps = Math.imul(salt | 0, 0x9e3779b1);
  return mix32(px ^ pz ^ ps) / 4294967296;
}
