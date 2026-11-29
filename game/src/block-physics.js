// Movement for a box-shaped body in a block world.
//
// Each axis is advanced and resolved on its own, which is cheap, stable, and
// lets the player stand on one block while the body overhangs the edge. The
// contact end of the body is pos.y: the feet while gravity pulls down, and also
// the feet while gravity pulls up. In the second case the body hangs below that
// point, so pos.y is the body's high end and its head is at pos.y - height.

import { BODY, MOVE } from './settings.js';

// Keeps the resolved body a hair clear of the block it landed on.
const SKIN = 0.001;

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

// Every solid cell the box currently overlaps.
function solidsUnder(world, box) {
  const found = [];
  const x0 = Math.floor(box.minX);
  const x1 = Math.floor(box.maxX - 1e-6);
  const y0 = Math.floor(box.minY);
  const y1 = Math.floor(box.maxY - 1e-6);
  const z0 = Math.floor(box.minZ);
  const z1 = Math.floor(box.maxZ - 1e-6);
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        if (world.isSolid(x, y, z)) found.push({ x, y, z });
      }
    }
  }
  return found;
}

// Advance one axis and push the body back out of anything it entered. Returns
// true when the move ends with the body resting on a block in the gravity
// direction (a landing).
function sweepAxis(world, player, axis, delta, feetUp) {
  if (delta === 0) return false;
  player.pos[axis] += delta;

  const hits = solidsUnder(world, bodyBounds(player.pos, feetUp));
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

  // Vertical: which face is a standing surface depends on how the body hangs.
  if (delta > 0) {
    if (feetUp) {
      // Head met a ceiling above: stop beneath it, no landing.
      player.pos.y = Math.min(...hits.map((hit) => hit.y)) - BODY.height - SKIN;
      player.vel.y = 0;
      return false;
    }
    // Rising feet-first into the inverted isle's underside: landing.
    player.pos.y = Math.min(...hits.map((hit) => hit.y)) - SKIN;
    player.vel.y = 0;
    return true;
  }

  if (!feetUp) {
    // Falling away from the underside and the head meets a top face: stop.
    player.pos.y = Math.max(...hits.map((hit) => hit.y)) + 1 + BODY.height + SKIN;
    player.vel.y = 0;
    return false;
  }
  // Falling onto a top face: landing.
  player.pos.y = Math.max(...hits.map((hit) => hit.y)) + 1 + SKIN;
  player.vel.y = 0;
  return true;
}

// One fixed slice of player motion. `wish` is a normalised horizontal direction
// in world space, already turned through the camera yaw. `gravitySign` is +1
// when gravity pulls down and -1 when it pulls up.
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
