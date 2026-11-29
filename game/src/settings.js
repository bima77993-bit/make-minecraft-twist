// Skyflip Isles — every tuned number of the place in one file.
//
// The world is two islands cut from one outline and hung in open sky. Their
// walking faces hold the whole trick: the sunny isle's top face is y = 1, and
// the inverted isle's underside is y = -14, so the player's feet always meet
// the world at one of those two heights. The plane halfway between them is the
// crossing line where gravity hands the body to the other island.
//
// Keep these values together: the portal maths in main.js and the landing
// queries in island-world.js both depend on the exact heights.

// A fixed seed, so every restart rebuilds exactly the same two isles.
export const WORLD_SEED = 0x5f17c0de;

// The mirror line between the isles (exactly halfway between the two feet
// heights). Crossing it triggers the portal hand-over.
export const FLIP_PLANE_Y = -6.5;

// Contact heights for the player's feet.
export const SUNNY_FEET_Y = 1;
export const SHADOW_FEET_Y = -14;

// A crossing body is placed this far beyond the destination's walking face and
// then falls the rest of the way in, feet first. Without this hand-over the
// 1.8-block body would strike the far island head-first and bounce forever.
export const REENTRY_MARGIN = 7.5;
export const DROP_ON_SUNNY_Y = SUNNY_FEET_Y + REENTRY_MARGIN; // 8.5
export const DROP_ON_SHADOW_Y = SHADOW_FEET_Y - REENTRY_MARGIN; // -21.5

// Where a run begins and where the Sky Beacon stands on the sunny isle.
export const SPAWN = { x: 0, y: SUNNY_FEET_Y, z: 9 };
export const BEACON = { x: 9, y: SUNNY_FEET_Y, z: -7 };

// The rules of a run.
export const CRYSTALS_TO_WIN = 6;
export const START_LIVES = 3;

// Both isles are cut from this one wavy ellipse, so a body leaving either edge
// always has the other isle underneath it. LEASH_RIM is a slightly tighter copy
// used while crossing, and LANDING_TOLERANCE forgives horizontal drift by a few
// blocks when deciding whether ground is below.
export const ISLE_RIM = { x: 19, z: 17.5 };
export const LEASH_RIM = { x: 17.7, z: 16.2 };
export const LANDING_TOLERANCE = 4;

// The player's body, measured from the contact end along the gravity axis.
export const BODY = { radius: 0.3, height: 1.8, eye: 1.62 };

// Walking, falling and jumping. Air control is deliberately weak so a transit
// across the gap keeps its shape.
export const MOVE = {
  walk: 5.6,
  air: 1.8,
  groundAccel: 14,
  airAccel: 3.2,
  gravity: 22,
  jump: 8.6,
  terminal: 34,
};

// How far the crosshair can reach a block.
export const REACH = 6.5;

// Beyond this box there is no island left, only the void.
export const VOID = { floor: -46, ceiling: 34, side: 44 };

// Mouse sensitivity, pitch clamp and the speed of the 180-degree camera roll.
// The exponential ease at 5.4 reaches 96% of the half turn in ~0.6 s.
export const VIEW = { mouse: 0.0022, pitchLimit: 1.53, rollRate: 5.4 };

// Blocks can only be placed inside this box.
export const BUILD = { side: 30, top: 18, bottom: -28 };

// How far from the beacon the E key still counts.
export const BEACON_REACH = 5;
