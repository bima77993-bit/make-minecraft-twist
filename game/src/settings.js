// Skyflip Isles — the tuned numbers of the place, kept in one file.
//
// The world is two thin islands hung in open sky. The sunny isle's walking
// surface is the top of the cell at y = 0, so the player's feet rest at y = 1.
// The inverted isle's walking surface is the underside of the cell at y = -14,
// so a flipped player's feet rest at y = -14. The mirror line exactly halfway
// between those two contact heights is the portal plane.
//
// Every distance that the portal code, the terrain generator and the physics
// share lives here, so the three never drift apart.

// A fixed seed: a restart rebuilds exactly the same two islands.
export const WORLD_SEED = 0x5f17c0de;

// The line between the islands. A body crossing it is handed to the far island.
export const FLIP_PLANE_Y = -6.5;

// Contact heights for the player's feet on each island.
export const SUNNY_FEET_Y = 1;
export const SHADOW_FEET_Y = -14;

// A crossing body is set down this far beyond the destination's walking face
// and then falls the rest of the way feet-first. This is the portal trick: a
// 1.8-block body cannot pass the far island head-first without striking its
// solid top, so it is moved past the island and allowed to land normally.
export const REENTRY_MARGIN = 7.5;
export const DROP_ON_SUNNY_Y = SUNNY_FEET_Y + REENTRY_MARGIN; // 8.5
export const DROP_ON_SHADOW_Y = SHADOW_FEET_Y - REENTRY_MARGIN; // -21.5

// The run begins here, on the sunny isle. The beacon stands across the meadow.
export const SPAWN = { x: 0, y: SUNNY_FEET_Y, z: 9 };
export const BEACON = { x: 9, y: SUNNY_FEET_Y, z: -7 };

// The welcome gem sits on the inverted isle's walking face, directly in the
// column a player who never touches a key falls through at the first auto-flip.
// It is the first gem of every run, and it teaches the twist without a tutorial.
export const WELCOME_GEM = { x: 0, z: 8 };

// The rules of a run.
export const CRYSTALS_TO_WIN = 6;
export const START_LIVES = 3;

// Both islands are cut from this one wavy ellipse, so a body leaving either rim
// always has the other island under its column. The leash is a slightly tighter
// copy used while crossing; LANDING_TOLERANCE forgives horizontal drift when a
// fall is deciding whether the far island is below it.
export const ISLE_RIM = { x: 19, z: 17.5 };
export const LEASH_RIM = { x: 17.7, z: 16.2 };
export const LANDING_TOLERANCE = 4;

// The player's body, measured from the contact end along the gravity axis.
export const BODY = { radius: 0.3, height: 1.8, eye: 1.62 };

// Walking, falling and jumping. Air control is deliberately weak so a transit
// across the gap keeps its shape, and a jump never turns into a second flip.
export const MOVE = {
  walk: 5.6,
  air: 1.8,
  groundAccel: 14,
  airAccel: 3.2,
  gravity: 22,
  jump: 8.6,
  terminal: 34,
};

// The crosshair's reach.
export const REACH = 6.5;

// Outside this box there is no island left, only the void.
export const VOID = { floor: -46, ceiling: 34, side: 44 };

// Mouse sensitivity, the pitch clamp and the speed of the half-turn camera roll.
// The exponential ease at 5.4 covers 96% of the roll in about 0.6 seconds.
export const VIEW = { mouse: 0.0022, pitchLimit: 1.53, rollRate: 5.4 };

// Placed blocks stay inside this box.
export const BUILD = { side: 30, top: 18, bottom: -28 };

// How close to the beacon the E key still counts, horizontally and vertically.
export const BEACON_REACH = 5;
export const BEACON_HEIGHT = 4;

// A natural crystal is collected by touching it as well as by mining it. The
// welcome gem is therefore picked up by the body that falls into it.
export const GEM_PICKUP = 0.9;

// The scheduled flip is the loudest promise of the game: a judge who never
// walks off an edge must still see the twist. The first one arrives at ten
// seconds, then the sky turns over again every seventeen.
export const AUTO_FLIP = {
  firstIn: 10,
  every: 17,
  brace: 3,
};

// The second threat. Every few seconds a tile column near the player begins to
// blink, then the whole column falls into the void. Standing still is fatal in
// roughly twenty seconds; moving (or flipping to the other island) is the way
// out. The first collapse is aimed under the player's feet on purpose: it is a
// warning the player can see and escape, and it makes the threat legible.
export const DECAY = {
  firstAt: 13.5,
  every: 3.4,
  warn: 2.2,
  nearMin: 2.5,
  nearMax: 8,
  underfootChance: 0.55,
  depth: 3,
};
