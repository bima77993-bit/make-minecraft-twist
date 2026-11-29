// Movement for a box-shaped player in a block world. Each axis is moved and
// resolved on its own, the classic voxel approach: cheap, stable, and it lets the
// player stand on a single block while their body overhangs the edge.
//
// pos.y is the contact end of the body along gravity: on the sunny isle the body
// extends upward from it, on the upside-down isle it hangs downward.

import { BODY, MOVE } from './settings.js';

const SKIN = 0.001;

// The axis-aligned box the body occupies. `feetUp` is true while gravity pulls
// down (sunny isle) and false while it pulls up (upside-down isle).
export function bodyBounds(pos, feetUp) {
  return {
    minX: pos.x - BODY.radius,
    maxX: pos.x + BODY.radius,
    minY: feetUp ? pos.y : pos.y - BODY.height,
    maxY: feetUp ? pos.y + BODY.height : pos.y,
    minZ: pos.z - BODY.radius,
    maxZ: pos.z + BODY.radius,
  };
}

export function boxHitsBlock(box, x, y, z) {
  return x + 1 > box.minX && x < box.maxX
    && y + 1 > box.minY && y < box.maxY
    && z + 1 > box.minZ && z < box.maxZ;
}

function solidContacts(world, box) {
  const found = [];
  const x0 = Math.floor(box.minX);
  const x1 = Math.floor(box.maxX - 1e-6);
  const y0 = Math.floor(box.minY);
  const y1 = Math.floor(box.maxY - 1e-6);
  const z0 = Math.floor(box.minZ);
  const z1 = Math.floor(box.maxZ - 1e-6);
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        if (world.isSolid(x, y, z)) found.push({ x, y, z });
      }
    }
  }
  return found;
}

// Move along one axis and push the body back out of whatever it entered. Returns
// true when the move ends on the gravity-side face of a block (a landing).
function sweepAxis(world, player, axis, delta, feetUp) {
  if (delta === 0) return false;
  player.pos[axis] += delta;

  const hits = solidContacts(world, bodyBounds(player.pos, feetUp));
  if (hits.length === 0) return false;

  if (axis === 'x') {
    player.pos.x = delta > 0
      ? Math.min(...hits.map((hit) => hit.x)) - BODY.radius - SKIN
      : Math.max(...hits.map((hit) => hit.x)) + 1 + BODY.radius + SKIN;
    player.vel.x = 0;
    return false;
  }

  if (axis === 'z') {
    player.pos.z = delta > 0
      ? Math.min(...hits.map((hit) => hit.z)) - BODY.radius - SKIN
      : Math.max(...hits.map((hit) => hit.z)) + 1 + BODY.radius + SKIN;
    player.vel.z = 0;
    return false;
  }

  // Vertical. Which face is the standing surface depends on how the body hangs.
  if (delta > 0) {
    if (feetUp) {
      // Head hit a ceiling: stop just below it, no landing.
      player.pos.y = Math.min(...hits.map((hit) => hit.y)) - BODY.height - SKIN;
      player.vel.y = 0;
      return false;
    }
    // Rising into the underside: feet meet it.
    player.pos.y = Math.min(...hits.map((hit) => hit.y)) - SKIN;
    player.vel.y = 0;
    return true;
  }

  if (!feetUp) {
    // Falling away from the underside into a ceiling: stop, no landing.
    player.pos.y = Math.max(...hits.map((hit) => hit.y)) + 1 + BODY.height + SKIN;
    player.vel.y = 0;
    return false;
  }
  // Falling onto a top face: feet meet it.
  player.pos.y = Math.max(...hits.map((hit) => hit.y)) + 1 + SKIN;
  player.vel.y = 0;
  return true;
}

// One fixed slice of player motion. `wish` is a normalised horizontal direction in
// world space; the caller has already turned WASD through the camera yaw.
export function stepBody(world, player, dt, wish, jumpPressed, gravitySign) {
  const feetUp = gravitySign > 0;
  const grounded = player.onGround;
  const accel = grounded ? MOVE.groundAccel : MOVE.airAccel;
  const topSpeed = grounded ? MOVE.walk : MOVE.air;
  const blend = 1 - Math.exp(-accel * dt);

  player.vel.x += (wish.x * topSpeed - player.vel.x) * blend;
  player.vel.z += (wish.z * topSpeed - player.vel.z) * blend;

  player.vel.y += (feetUp ? -MOVE.gravity : MOVE.gravity) * dt;
  player.vel.y = Math.max(-MOVE.terminal, Math.min(MOVE.terminal, player.vel.y));

  if (jumpPressed && grounded) {
    player.vel.y = feetUp ? MOVE.jump : -MOVE.jump;
    player.onGround = false;
  }

  player.onGround = false;
  sweepAxis(world, player, 'x', player.vel.x * dt, feetUp);
  sweepAxis(world, player, 'z', player.vel.z * dt, feetUp);
  player.onGround = sweepAxis(world, player, 'y', player.vel.y * dt, feetUp);
  return player.onGround;
}
