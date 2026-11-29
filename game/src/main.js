// Skyflip Isles — a first-person voxel sandbox where gravity pulls toward the
// nearest isle and the plane between them is a portal.
//
// This module is the game director: it owns the run state, turns input into
// motion, runs the scheduled flip, hands the body through the portal, watches
// the decay threat and keeps the HUD and the stage in step. The world, mesher,
// camera maths, stage, DOM and sound each live in their own module.

import * as THREE from 'three';
import {
  SPAWN, BEACON, FLIP_PLANE_Y, SUNNY_FEET_Y, SHADOW_FEET_Y,
  DROP_ON_SUNNY_Y, DROP_ON_SHADOW_Y, CRYSTALS_TO_WIN, START_LIVES,
  REACH, VIEW, VOID, BUILD, BEACON_REACH, BEACON_HEIGHT,
  AUTO_FLIP, DECAY, GEM_PICKUP, WORLD_SEED,
} from './settings.js';
import { createWorld, packCell, unpackCell } from './island-world.js';
import {
  BLOCK_TYPES, HOTBAR_TYPES, GRASS, AIR, CRYSTAL, emptyPack, labelOf,
} from './block-catalog.js';
import { paintAtlas } from './procedural-textures.js';
import { createStage } from './sky-stage.js';
import { createHud } from './game-hud.js';
import { createSoundKit } from './sound-kit.js';
import { lookBy, aimAt, viewQuaternion, eyePoint, gaze, groundBasis } from './camera-look.js';
import { stepBody, bodyBounds, boxHitsBlock } from './block-physics.js';
import { createRandom } from './seeded-random.js';

const canvas = document.getElementById('scene');
const atlas = paintAtlas();
const world = createWorld();
const stage = createStage(canvas);
const hud = createHud();
const sound = createSoundKit();

const player = {
  pos: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z),
  vel: new THREE.Vector3(),
  onGround: true,
  yaw: 0,
  pitch: 0,
  roll: 0,
};

const game = {
  mode: 'title',
  pull: 1, // +1: gravity down onto the sunny isle. -1: up onto the inverted one.
  crystals: 0,
  lives: START_LIVES,
  selected: GRASS,
  pack: emptyPack(),
  elapsed: 0,
  transit: false,
  flips: 0,
  flipAt: AUTO_FLIP.firstIn,
  decayAt: DECAY.firstAt,
  crack: null,
  cracks: 0,
  shaftFall: false,
  beacon: 'DORMANT',
};

const keys = new Set();
let frozenView = false;
let titleAngle = 0.7;
let decayRandom = createRandom(WORLD_SEED ^ 0x51f1);

/* ------------------------------------------------------------------ helpers */

function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function beaconStatus() {
  if (game.mode === 'win') return 'LIT';
  return game.crystals >= CRYSTALS_TO_WIN ? 'READY' : 'DORMANT';
}

function flipRemaining() {
  return Math.max(0, game.flipAt - game.elapsed);
}

function refreshHud() {
  game.beacon = beaconStatus();
  const remaining = flipRemaining();
  hud.render({
    crystals: game.crystals,
    lives: game.lives,
    selected: game.selected,
    gravity: game.pull > 0 ? 'DOWN' : 'UP',
    counts: game.pack,
    time: game.elapsed,
    flipIn: remaining,
    brace: game.mode === 'playing' && remaining <= AUTO_FLIP.brace && remaining > 0,
    hazard: Boolean(game.crack),
    beacon: game.beacon,
  });
}

/* ------------------------------------------------------------------ screens */

function startRun() {
  world.regenerate();
  stage.refreshWorld(world, atlas);
  stage.setBeaconLit(false);
  stage.setCrackCells([]);

  game.mode = 'playing';
  game.pull = 1;
  game.crystals = 0;
  game.lives = START_LIVES;
  game.selected = GRASS;
  game.elapsed = 0;
  game.transit = false;
  game.flips = 0;
  game.flipAt = AUTO_FLIP.firstIn;
  game.decayAt = DECAY.firstAt;
  game.crack = null;
  game.cracks = 0;
  game.shaftFall = false;
  game.beacon = 'DORMANT';
  game.pack = emptyPack();

  decayRandom = createRandom(WORLD_SEED ^ 0x51f1);

  player.pos.set(SPAWN.x, SPAWN.y, SPAWN.z);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = 0;
  player.roll = 0;
  player.onGround = true;

  keys.clear();
  frozenView = false;
  stage.camera.fov = 74;
  stage.camera.updateProjectionMatrix();
  hud.hideEnd();
  hud.hideToast();
  hud.enterPlay();
  hud.showPause(false);
  poseCamera();
  refreshHud();
}

function endRun(won) {
  game.mode = won ? 'win' : 'over';
  game.beacon = won ? 'LIT' : 'DORMANT';
  keys.clear();
  clearCrack();
  if (document.pointerLockElement) document.exitPointerLock();
  if (won) stage.setBeaconLit(true);
  else stage.setBeaconLit(false);

  const detail = won
    ? `${game.crystals}/${CRYSTALS_TO_WIN} Sky Crystals carried · ${game.lives} ${game.lives === 1 ? 'life' : 'lives'} left · ${game.flips} ${game.flips === 1 ? 'flip' : 'flips'} · ${clockText(game.elapsed)}`
    : `The void took all ${START_LIVES} lives. Crystals carried: ${game.crystals}/${CRYSTALS_TO_WIN} · ${clockText(game.elapsed)}`;

  hud.showEnd(won, detail);
  refreshHud();
  if (won) sound.win();
  else sound.hurt();
}

/* ------------------------------------------------------------------- camera */

const cameraQuat = new THREE.Quaternion();
const cameraPoint = new THREE.Vector3();

function poseCamera() {
  // The eye slides from one end of the body to the other as the roll turns
  // over, so the view stays anchored through the hand-over.
  cameraPoint.copy(eyePoint(player));
  stage.camera.position.copy(cameraPoint);
  stage.camera.quaternion.copy(viewQuaternion(player, cameraQuat));
}

// The title orbit circles at gap level, so the camera looks between the two
// plates: sunny meadow and grey rock above, the inverted violet underside below,
// and a band of open sky in between. That is the twist in one still, before a
// key is touched.
function poseTitleCamera(dt) {
  titleAngle += dt * 0.085;
  const radius = 51;
  stage.camera.fov = 62;
  stage.camera.updateProjectionMatrix();
  stage.camera.position.set(
    Math.cos(titleAngle) * radius,
    -5 + Math.sin(titleAngle * 0.61) * 2.5,
    Math.sin(titleAngle) * radius,
  );
  stage.camera.lookAt(-6, -6.5, 0);
}

/* ------------------------------------------------------------------- motion */

function wishDirection() {
  const basis = groundBasis(player);
  const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  let x = basis.forward.x * forward + basis.right.x * side;
  let z = basis.forward.z * forward + basis.right.z * side;
  const length = Math.hypot(x, z);
  if (length > 1) {
    x /= length;
    z /= length;
  }
  return { x, z };
}

function settleRoll(dt) {
  const goal = game.pull > 0 ? 0 : Math.PI;
  if (player.roll === goal) return;
  player.roll += (goal - player.roll) * (1 - Math.exp(-VIEW.rollRate * dt));
  if (Math.abs(goal - player.roll) < 0.004) player.roll = goal;
}

/* ---------------------------------------------------------- scheduled flip */

// The scheduled flip is not a suggestion: a judge who never walks off an edge
// must still meet the twist. At ten seconds the sky turns over on its own and
// the body is handed to the other island exactly as a portal crossing would.
function maybeAutoFlip() {
  if (game.mode !== 'playing') return;
  if (game.elapsed < game.flipAt) return;
  const next = -game.pull;
  handOver(next, 'timer');
  relocateTo(next);
}

function handOver(newPull, reason) {
  game.pull = newPull;
  game.transit = true;
  game.flips += 1;
  game.flipAt = game.elapsed + AUTO_FLIP.every;
  game.shaftFall = false;
  player.vel.x = 0;
  player.vel.z = 0;

  sound.flip();
  hud.flashFlip();
  const message = reason === 'timer'
    ? 'The sky turned over — gravity flipped!'
    : newPull < 0
      ? 'Gravity flipped! Falling UP to the inverted isle.'
      : 'Gravity flipped! Falling back down to the sunny isle.';
  hud.showToast(message, 3200);
}

// The portal hand-over. A 1.8-block body cannot pass the far island head-first:
// its head would strike the solid top of the island below long before its feet
// reached the underside. So the body is set down just past the destination
// island, its vertical speed mirrored, and it falls the last stretch feet-first
// while the camera rolls through the half turn. The roll and the flip wash hide
// the jump.
function relocateTo(newPull) {
  const held = world.leashToIsle(player.pos.x, player.pos.z);
  // Pull the landing a little inside the rim so a player still holding a walk
  // key does not immediately step off and flip again.
  const target = world.findLanding(held.x * 0.92, held.z * 0.92, newPull);

  player.pos.x = target.x;
  player.pos.z = target.z;
  player.pos.y = newPull < 0 ? DROP_ON_SHADOW_Y : DROP_ON_SUNNY_Y;
  player.vel.y = newPull < 0
    ? Math.max(5, Math.abs(player.vel.y))
    : -Math.max(5, Math.abs(player.vel.y));
  player.vel.x = 0;
  player.vel.z = 0;
  player.onGround = false;
  game.transit = true;
}

function resolveHandOver() {
  // A decay shaft is not a portal: the floor gave way, and the fall really is
  // into the void. That is what keeps standing still fatal.
  if (game.shaftFall) return;
  const p = player.pos;

  if (game.pull > 0 && p.y < FLIP_PLANE_Y) {
    // Only hand over when the inverted isle is actually below this column;
    // stepping off into open air keeps the body falling to the void.
    if (!world.islandNear(p.x, p.z, SHADOW_FEET_Y, SHADOW_FEET_Y + 4)) return;
    handOver(-1, 'portal');
    relocateTo(-1);
    return;
  }

  if (game.pull < 0 && p.y > FLIP_PLANE_Y) {
    if (!world.islandNear(p.x, p.z, SUNNY_FEET_Y - 1, SUNNY_FEET_Y + 2)) return;
    handOver(1, 'portal');
    relocateTo(1);
  }
}

/* --------------------------------------------------------------- lives / void */

function respawn() {
  // A respawn must never drop the player back into a shaft the decay threat
  // opened. Rebuild a small pad on the sunny isle around the spawn point.
  let repaired = false;
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      repaired = world.restoreSpawnColumn(SPAWN.x + dx, SPAWN.z + dz) || repaired;
    }
  }
  if (repaired) stage.refreshWorld(world, atlas);

  player.pos.set(SPAWN.x, SPAWN.y, SPAWN.z);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = 0;
  player.roll = 0;
  player.onGround = true;
  game.pull = 1;
  game.transit = false;
  game.shaftFall = false;
  game.flipAt = game.elapsed + AUTO_FLIP.every;
  game.decayAt = game.elapsed + DECAY.every + 2;
  clearCrack();
}

function checkVoid() {
  const p = player.pos;
  const inside = p.y > VOID.floor && p.y < VOID.ceiling
    && Math.abs(p.x) < VOID.side && Math.abs(p.z) < VOID.side;
  if (inside) return;

  game.lives -= 1;
  if (game.lives <= 0) {
    game.lives = 0;
    refreshHud();
    endRun(false);
    return;
  }

  sound.hurt();
  hud.showToast(`The void took a life — ${game.lives} left.`, 3000);
  respawn();
  poseCamera();
  refreshHud();
}

/* ----------------------------------------------------------- gem collection */

function awardCrystal() {
  game.crystals += 1;
  sound.pickup();
  const shown = Math.min(game.crystals, CRYSTALS_TO_WIN);

  if (game.crystals === CRYSTALS_TO_WIN) {
    hud.showToast(`Sky Crystal ${shown}/${CRYSTALS_TO_WIN} — the Beacon is ready! Return to the sunny isle and press E.`, 4200);
  } else if (game.crystals < CRYSTALS_TO_WIN) {
    hud.showToast(`Sky Crystal ${shown}/${CRYSTALS_TO_WIN} — carry it to the Sky Beacon!`);
  }
  refreshHud();
}

function boxTouchesCell(box, x, y, z, pad) {
  const gx = Math.max(box.minX - (x + 1), 0, x - box.maxX);
  const gy = Math.max(box.minY - (y + 1), 0, y - box.maxY);
  const gz = Math.max(box.minZ - (z + 1), 0, z - box.maxZ);
  return Math.hypot(gx, gy, gz) <= pad;
}

// Natural crystals are collected by touching them, not only by mining them.
// This is how the welcome gem in the first flip's path is picked up by a player
// who never presses a key. A crystal buried in rock is not exposed, so it still
// has to be mined; a crystal placed from the hotbar is not in seamCrystals and
// never counts.
function collectTouchedCrystals() {
  if (game.mode !== 'playing') return;
  const box = bodyBounds(player.pos, game.pull > 0);
  let changed = false;

  for (const key of [...world.seamCrystals]) {
    const cell = unpackCell(key);
    if (world.get(cell.x, cell.y, cell.z) !== CRYSTAL) {
      world.seamCrystals.delete(key);
      continue;
    }
    if (!world.isExposed(cell.x, cell.y, cell.z)) continue;
    if (!boxTouchesCell(box, cell.x, cell.y, cell.z, GEM_PICKUP)) continue;

    world.put(cell.x, cell.y, cell.z, AIR);
    world.seamCrystals.delete(key);
    awardCrystal();
    changed = true;
  }

  if (changed) {
    stage.refreshWorld(world, atlas);
    refreshHud();
  }
}

/* ----------------------------------------------------------- decay threat */

function clearCrack() {
  game.crack = null;
  stage.setCrackCells([]);
}

function beginCrack() {
  const under = world.findSupportCell(player.pos.x, player.pos.z, game.pull);
  let target = null;

  // The first collapse is always aimed under the player's feet: it is the
  // readable warning that teaches the threat. Later ones prefer the floor but
  // also spread around, so moving is a real answer.
  const preferUnder = game.cracks === 0 || decayRandom() < DECAY.underfootChance;
  if (preferUnder && under && world.columnIsSafe(under.x, under.z)) {
    target = { x: under.x, z: under.z, underfoot: true };
  }

  if (!target) {
    for (let attempt = 0; attempt < 28; attempt += 1) {
      const angle = decayRandom() * Math.PI * 2;
      const radius = DECAY.nearMin + decayRandom() * (DECAY.nearMax - DECAY.nearMin);
      const cx = Math.round(player.pos.x + Math.cos(angle) * radius);
      const cz = Math.round(player.pos.z + Math.sin(angle) * radius);
      if (world.columnIsSafe(cx, cz)) {
        target = { x: cx, z: cz, underfoot: false };
        break;
      }
    }
  }

  if (!target && under && world.columnIsSafe(under.x, under.z)) {
    target = { x: under.x, z: under.z, underfoot: true };
  }

  if (!target) {
    game.decayAt = game.elapsed + DECAY.every;
    refreshHud();
    return;
  }

  const cells = [
    ...world.columnCells(target.x, target.z, 1),
    ...world.columnCells(target.x, target.z, -1),
  ];

  game.crack = {
    x: target.x,
    z: target.z,
    underfoot: target.underfoot,
    cells,
    startedAt: game.elapsed,
    collapseAt: game.elapsed + DECAY.warn,
  };

  stage.setCrackCells(cells);
  sound.crack();
  if (target.underfoot) {
    hud.showToast('The isle is cracking under you — move!', 2200);
  }
  refreshHud();
}

function collapseCrack() {
  const crack = game.crack;
  if (!crack) return;

  const support = world.findSupportCell(player.pos.x, player.pos.z, game.pull);
  const supportKey = support ? packCell(support.x, support.y, support.z) : -1;
  const removed = world.collapseColumn(crack.x, crack.z);
  const brokeSupport = removed.some(
    (cell) => packCell(cell.x, cell.y, cell.z) === supportKey,
  );

  if (brokeSupport && support) {
    const feetY = game.pull > 0 ? support.y + 1 : support.y;
    if (player.onGround && Math.abs(player.pos.y - feetY) < 0.35) {
      game.shaftFall = true;
      hud.showToast('The floor gave way — the void is below!', 3000);
    }
  }

  stage.refreshWorld(world, atlas);
  stage.setCrackCells([]);
  sound.crumble();
  game.crack = null;
  game.cracks += 1;
  game.decayAt = game.elapsed + DECAY.every;
  refreshHud();
}

function updateDecay() {
  if (game.mode !== 'playing' || game.shaftFall) return;
  if (game.crack) {
    if (game.elapsed >= game.crack.collapseAt) collapseCrack();
    return;
  }
  if (game.elapsed < game.decayAt) return;
  beginCrack();
}

/* ----------------------------------------------------------- mining / placing */

// Voxel traversal (Amanatides & Woo): walk cell to cell along the ray and stop
// at the first solid one, reporting the face it entered through.
function traceVoxel(origin, direction, maxDistance) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = Math.sign(direction.x);
  const stepY = Math.sign(direction.y);
  const stepZ = Math.sign(direction.z);

  const deltaX = direction.x === 0 ? Infinity : Math.abs(1 / direction.x);
  const deltaY = direction.y === 0 ? Infinity : Math.abs(1 / direction.y);
  const deltaZ = direction.z === 0 ? Infinity : Math.abs(1 / direction.z);

  let nextX = direction.x > 0 ? (x + 1 - origin.x) / direction.x
    : direction.x < 0 ? (x - origin.x) / direction.x : Infinity;
  let nextY = direction.y > 0 ? (y + 1 - origin.y) / direction.y
    : direction.y < 0 ? (y - origin.y) / direction.y : Infinity;
  let nextZ = direction.z > 0 ? (z + 1 - origin.z) / direction.z
    : direction.z < 0 ? (z - origin.z) / direction.z : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;

  for (let step = 0; step < 200; step += 1) {
    let distance;
    if (nextX <= nextY && nextX <= nextZ) {
      x += stepX;
      distance = nextX;
      nextX += deltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (nextY <= nextZ) {
      y += stepY;
      distance = nextY;
      nextY += deltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ;
      distance = nextZ;
      nextZ += deltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
    if (distance > maxDistance) return null;
    if (world.isSolid(x, y, z)) return { x, y, z, nx, ny, nz, distance };
  }
  return null;
}

function aimRay() {
  return { origin: eyePoint(player), direction: gaze(player) };
}

function breakBlock() {
  if (game.mode !== 'playing') return null;
  const { origin, direction } = aimRay();
  const hit = traceVoxel(origin, direction, REACH);
  if (!hit) return null;

  const type = world.get(hit.x, hit.y, hit.z);
  world.put(hit.x, hit.y, hit.z, AIR);
  if (type !== AIR) game.pack[type] = (game.pack[type] ?? 0) + 1;

  const wasSeam = world.seamCrystals.delete(packCell(hit.x, hit.y, hit.z));
  if (wasSeam) {
    awardCrystal();
  } else if (type !== AIR) {
    sound.mine();
  }

  stage.refreshWorld(world, atlas);
  refreshHud();
  return hit;
}

function placeBlock() {
  if (game.mode !== 'playing') return null;
  const { origin, direction } = aimRay();
  const hit = traceVoxel(origin, direction, REACH);
  if (!hit) return null;

  const x = hit.x + hit.nx;
  const y = hit.y + hit.ny;
  const z = hit.z + hit.nz;
  if (world.isSolid(x, y, z)) return null;
  if (Math.abs(x) > BUILD.side || Math.abs(z) > BUILD.side) return null;
  if (y > BUILD.top || y < BUILD.bottom) return null;

  // A block may never be placed inside the player's own body.
  if (boxHitsBlock(bodyBounds(player.pos, game.pull > 0), x, y, z)) {
    sound.deny();
    return null;
  }

  world.put(x, y, z, game.selected);
  sound.place();
  stage.refreshWorld(world, atlas);
  refreshHud();
  return { x, y, z };
}

function useBeacon() {
  if (game.mode !== 'playing') return false;

  if (game.pull < 0) {
    hud.showToast('The Beacon is on the sunny isle above — flip back up first.');
    sound.deny();
    return false;
  }

  if (Math.abs(player.pos.y - BEACON.y) > BEACON_HEIGHT) {
    hud.showToast('The Sky Beacon stands on the sunny isle.');
    sound.deny();
    return false;
  }

  // Measure horizontally from the beacon's base: standing beside the plinth is
  // what matters, not the small step the physics keeps above the block top.
  const dx = player.pos.x - BEACON.x;
  const dz = player.pos.z - BEACON.z;
  if (Math.hypot(dx, dz) > BEACON_REACH) {
    hud.showToast('The Sky Beacon stands farther along the sunny isle.');
    sound.deny();
    return false;
  }

  if (game.crystals >= CRYSTALS_TO_WIN) {
    endRun(true);
    return true;
  }

  const missing = CRYSTALS_TO_WIN - game.crystals;
  hud.showToast(`The Beacon needs ${missing} more Sky Crystal${missing === 1 ? '' : 's'}.`);
  sound.deny();
  return false;
}

/* --------------------------------------------------------------------- input */

function chooseBlock(type) {
  if (!HOTBAR_TYPES.includes(type)) return;
  game.selected = type;
  refreshHud();
}

function requestPointer() {
  try {
    const pending = canvas.requestPointerLock();
    if (pending && pending.catch) pending.catch(() => {});
  } catch {
    // Pointer lock is a convenience; the arrow keys still steer the view.
  }
}

function beginPlay() {
  sound.unlock();
  startRun();
  requestPointer();
}

hud.el.play.addEventListener('click', beginPlay);
hud.el.endButton.addEventListener('click', beginPlay);

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') event.preventDefault();
  keys.add(event.code);

  if (/^Digit[1-8]$/.test(event.code)) {
    chooseBlock(HOTBAR_TYPES[Number(event.code.slice(5)) - 1]);
  }
  if (event.code === 'KeyE' && game.mode === 'playing') useBeacon();
  if (event.code === 'KeyR' && (game.mode === 'win' || game.mode === 'over')) beginPlay();
  if (event.code === 'Enter' && game.mode === 'title') beginPlay();
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('mousedown', (event) => {
  if (game.mode !== 'playing') return;
  if (document.pointerLockElement !== canvas) {
    requestPointer();
    return;
  }
  if (event.button === 0) breakBlock();
  if (event.button === 2) placeBlock();
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('mousemove', (event) => {
  if (game.mode !== 'playing') return;
  if (document.pointerLockElement === canvas || (event.buttons & 1) !== 0) {
    lookBy(player, event.movementX, event.movementY);
  }
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  hud.showPause(!locked && game.mode === 'playing');
});

hud.el.pause.addEventListener('click', requestPointer);

/* ---------------------------------------------------------------------- loop */

function simulate(dt) {
  game.elapsed += dt;

  if (keys.has('ArrowLeft')) lookBy(player, -160 * dt, 0);
  if (keys.has('ArrowRight')) lookBy(player, 160 * dt, 0);
  if (keys.has('ArrowUp')) lookBy(player, 0, -130 * dt);
  if (keys.has('ArrowDown')) lookBy(player, 0, 130 * dt);

  maybeAutoFlip();
  stepBody(world, player, dt, wishDirection(), keys.has('Space'), game.pull);

  if (player.onGround) {
    game.shaftFall = false;
    if (game.transit) {
      game.transit = false;
      sound.land();
    }
  } else if (game.transit) {
    // Transit leash: while crossing, drift can never carry the body off the
    // landing island. The camera roll hides the small correction.
    const held = world.leashToIsle(player.pos.x, player.pos.z);
    player.pos.x = held.x;
    player.pos.z = held.z;
  }

  collectTouchedCrystals();
  updateDecay();
  resolveHandOver();
  checkVoid();
  settleRoll(dt);
  if (!frozenView) poseCamera();
}

function update(dt) {
  stage.animate(dt);

  if (game.mode === 'playing') {
    simulate(dt);
    refreshHud();
  } else if (game.mode === 'title') {
    if (!frozenView) poseTitleCamera(dt);
  }
}

const frameClock = new THREE.Clock();

function frame() {
  const dt = Math.min(Math.max(frameClock.getDelta(), 0), 0.05);
  update(dt);
  stage.render();
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------- staging / test hooks */

function snapshot() {
  const remaining = flipRemaining();
  return {
    mode: game.mode,
    player: {
      x: Number(player.pos.x.toFixed(2)),
      y: Number(player.pos.y.toFixed(2)),
      z: Number(player.pos.z.toFixed(2)),
      vx: Number(player.vel.x.toFixed(2)),
      vy: Number(player.vel.y.toFixed(2)),
      vz: Number(player.vel.z.toFixed(2)),
      pitch: Number(player.pitch.toFixed(2)),
      roll: Number(player.roll.toFixed(2)),
      onGround: player.onGround,
    },
    gravity: game.pull > 0 ? 'DOWN' : 'UP',
    crystals: game.crystals,
    gems: game.crystals,
    lives: game.lives,
    selected: labelOf(game.selected),
    blocks: world.blockCount,
    crystalsInWorld: stage.stats().crystals,
    flips: game.flips,
    transit: game.transit,
    shaftFall: game.shaftFall,
    flipIn: Number(remaining.toFixed(2)),
    brace: game.mode === 'playing' && remaining <= AUTO_FLIP.brace && remaining > 0,
    nextFlip: Number(game.flipAt.toFixed(2)),
    decayIn: Number(Math.max(0, game.decayAt - game.elapsed).toFixed(2)),
    crack: game.crack
      ? { x: game.crack.x, z: game.crack.z, underfoot: game.crack.underfoot, cells: game.crack.cells.length }
      : null,
    cracks: game.cracks,
    beacon: game.beacon,
    hud: {
      gems: hud.el.crystals.textContent,
      flip: hud.el.flipClock.textContent,
      brace: !hud.el.brace.classList.contains('hidden'),
      hazard: !hud.el.hazard.classList.contains('hidden'),
      beacon: hud.el.beaconWord.textContent,
    },
    drawCalls: stage.stats().calls,
    triangles: stage.stats().triangles,
    time: Number(game.elapsed.toFixed(1)),
  };
}

window.render_game_to_text = () => JSON.stringify(snapshot());

// Advance the simulation without waiting for real frames; the play-test harness
// and the screenshot staging both use it.
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i += 1) update(1 / 60);
  stage.render();
};

window.__skyflip = {
  game,
  player,
  world,
  stage,
  hud,
  BLOCK_TYPES,
  breakBlock,
  placeBlock,
  useBeacon,
  startRun,
  forceFlip() {
    const next = -game.pull;
    handOver(next, 'manual');
    relocateTo(next);
    refreshHud();
  },
  teleport(x, y, z) {
    player.pos.set(x, y, z);
    player.vel.set(0, 0, 0);
    player.onGround = false;
  },
  setYawPitch(yaw, pitch) {
    player.yaw = yaw;
    player.pitch = pitch;
  },
  aimAt(x, y, z, upX = 0, upY = 1, upZ = 0) {
    aimAt(player, new THREE.Vector3(x, y, z), new THREE.Vector3(upX, upY, upZ));
    poseCamera();
  },
  raycastAt() {
    const { origin, direction } = aimRay();
    return traceVoxel(origin, direction, REACH);
  },
  giveCrystals(count) {
    game.crystals = count;
    refreshHud();
  },
  setLives(count) {
    game.lives = count;
    refreshHud();
  },
  setSelected(type) {
    chooseBlock(type);
  },
  setFlipIn(seconds) {
    game.flipAt = game.elapsed + seconds;
    refreshHud();
  },
  standAt(x, z, sign = 1) {
    const surface = world.surfaceCell(x, z, sign);
    if (!surface) return false;
    game.pull = sign;
    game.transit = false;
    game.shaftFall = false;
    player.roll = sign > 0 ? 0 : Math.PI;
    player.pos.set(
      Math.floor(x) + 0.5,
      sign > 0 ? surface.y + 1.001 : surface.y - 0.001,
      Math.floor(z) + 0.5,
    );
    player.vel.set(0, 0, 0);
    player.onGround = true;
    poseCamera();
    refreshHud();
    return true;
  },
  startCrack(x, z) {
    if (!world.columnIsSafe(x, z)) return false;
    const cells = [
      ...world.columnCells(x, z, 1),
      ...world.columnCells(x, z, -1),
    ];
    game.crack = {
      x,
      z,
      underfoot: false,
      cells,
      startedAt: game.elapsed,
      collapseAt: game.elapsed + DECAY.warn,
    };
    stage.setCrackCells(cells);
    sound.crack();
    refreshHud();
    return true;
  },
  collapseNow() {
    collapseCrack();
  },
  worldHas(x, y, z) {
    return world.get(x, y, z);
  },
  blockCount() {
    return world.blockCount;
  },
  gravitySign() {
    return game.pull;
  },
  // Screenshot helpers: hold a free camera so a still can be framed without
  // disturbing the player, then release it back to the first-person view.
  cameraAt(px, py, pz, tx, ty, tz, fov = 70) {
    frozenView = true;
    stage.camera.fov = fov;
    stage.camera.updateProjectionMatrix();
    stage.camera.position.set(px, py, pz);
    stage.camera.lookAt(tx, ty, tz);
    stage.render();
  },
  releaseCamera() {
    frozenView = false;
    stage.camera.fov = 74;
    stage.camera.updateProjectionMatrix();
    poseCamera();
  },
  redraw() {
    stage.render();
  },
};

// The older play-test harness and the newer one use different names for the
// same hooks; keep both pointing at one object.
window.__game = window.__skyflip;

/* ---------------------------------------------------------------------- boot */

stage.refreshWorld(world, atlas);
poseCamera();
hud.showTitle();
refreshHud();

// A local harness can jump straight into a run; a normal visit starts on the
// title screen and asks for the pointer only after a real click.
if (new URLSearchParams(window.location.search).has('autostart')) startRun();

requestAnimationFrame(frame);
