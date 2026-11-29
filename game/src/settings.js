// Every tuned number in Skyflip Isles, in one place: the two isles' heights,
// the portal line between them, the player's body and the rules that end a run.
// Keeping them here means the world, the portal jump and the camera all work
// from the same description of the place.

// Fixed, so every restart rebuilds the same two isles.
export const WORLD_SEED = 0x5f17c0de;

// The open air between the isles; the plane halfway down is the hand-over line.
export const GAP_CENTRE_Y = -6.5;

// Walking surfaces, measured at the player's feet: the sunny isle's top face,
// then the underside of the upside-down isle.
export const SUNNY_FEET_Y = 1;
export const SHADOW_FEET_Y = -14;

// Where a flipping body is set down: outside the destination isle, so the rest
// of the fall arrives feet-first instead of head-first into its rock.
export const DROP_ONTO_SUNNY_Y = SUNNY_FEET_Y + (SUNNY_FEET_Y - GAP_CENTRE_Y); // 8.5
export const DROP_ONTO_SHADOW_Y = SHADOW_FEET_Y - (GAP_CENTRE_Y - SHADOW_FEET_Y); // -21.5

// Start point and goal.
export const SPAWN = { x: 0, y: SUNNY_FEET_Y, z: 6 };
export const BEACON = { x: 6, y: SUNNY_FEET_Y, z: -5 };
export const CRYSTALS_TO_WIN = 6;
export const START_LIVES = 3;

// Both isles are cut from this one outline, a wavy ellipse, so a body that
// leaves either edge always ends over the other isle.
export const ISLE_RIM = { x: 11.2, z: 10.2 };
// A slightly tighter outline used while transiting, so drift cannot miss.
export const LEASH_RIM = { x: 10.0, z: 9.1 };
// How far beside the landing column the flip still accepts ground.
export const LANDING_TOLERANCE = 4;

// Body, measured from the feet along the gravity axis.
export const BODY = { radius: 0.3, height: 1.8, eye: 1.62 };
export const MOVE = {
  walk: 5.4,
  air: 1.8,
  groundAccel: 14,
  airAccel: 3.5,
  gravity: 22,
  jump: 8.6,
  terminal: 32,
};
export const REACH = 6;

// Outside this box there is nothing to land on: the void.
export const VOID = { floor: -38, ceiling: 28, side: 34 };

// Mouse look and the flip's camera roll.
export const VIEW = { mouse: 0.0022, pitchLimit: 1.53, rollRate: 5.2 };

// Placing blocks stays near the isles.
export const BUILD = { side: 26, top: 16, bottom: -24 };
