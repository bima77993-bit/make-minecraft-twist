// Camera orientation as three scalars: yaw, pitch and roll.
//
// Yaw and pitch steer the view; roll is the smooth half turn that arrives with a
// gravity flip. Keeping them as scalars makes the roll animation (and its undo)
// trivial, and lets the eye slide from one end of the body to the other as the
// roll passes 90 degrees, so the view never jumps during the portal hand-over.

import * as THREE from 'three';
import { BODY, VIEW } from './settings.js';

const orientation = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchQuat = new THREE.Quaternion();
const worldUp = new THREE.Vector3(0, 1, 0);
const levelUp = new THREE.Vector3();
const tiltedUp = new THREE.Vector3();
const forward = new THREE.Vector3();
const levelOrientation = new THREE.Euler(0, 0, 0, 'YXZ');
const sideVector = new THREE.Vector3();

export function viewQuaternion(player, out = new THREE.Quaternion()) {
  orientation.set(player.pitch, player.yaw, player.roll, 'YXZ');
  return out.setFromEuler(orientation);
}

// The eye sits BODY.eye from the contact end along the body's own up direction:
// with a half roll that direction points at the world's floor, so the eye hangs
// below the contact point and the player is properly upside down.
export function eyePoint(player, out = new THREE.Vector3()) {
  return out.set(
    player.pos.x,
    player.pos.y + Math.cos(player.roll) * BODY.eye,
    player.pos.z,
  );
}

// Mouse or arrow-key look. Upside down the screen's up is the world's down, so
// the same drag turns the view the other way.
export function lookBy(player, dx, dy) {
  const spin = Math.cos(player.roll);
  player.yaw -= dx * VIEW.mouse * spin;
  const pitch = player.pitch - dy * VIEW.mouse * spin;
  player.pitch = Math.max(-VIEW.pitchLimit, Math.min(VIEW.pitchLimit, pitch));
}

// Point the view at a world position with a chosen screen-up vector, then read
// the orientation back into yaw/pitch/roll so normal look keeps working. Used
// to frame screenshots and to settle the view after a respawn.
export function aimAt(player, target, up = worldUp) {
  const eye = eyePoint(player);
  const matrix = new THREE.Matrix4().lookAt(eye, target, up);
  const quat = scratchQuat.setFromRotationMatrix(matrix);

  forward.set(0, 0, -1).applyQuaternion(quat);
  player.pitch = Math.asin(Math.max(-1, Math.min(1, forward.y)));
  player.yaw = Math.atan2(-forward.x, -forward.z);

  // Roll is the angle between the wanted screen-up and the unrolled camera's
  // up, measured around the view direction.
  levelOrientation.set(player.pitch, player.yaw, 0, 'YXZ');
  levelUp.set(0, 1, 0).applyEuler(levelOrientation);
  tiltedUp.set(0, 1, 0).applyQuaternion(quat);
  const sideways = sideVector.copy(tiltedUp).cross(levelUp).dot(forward);
  player.roll = Math.atan2(sideways, tiltedUp.dot(levelUp));
  return quat;
}

// Horizontal camera axes for turning WASD into a world direction. Looking
// straight up or down leaves the forward vector vertical, so yaw supplies the
// fallback in that case.
export function groundBasis(player) {
  const quat = viewQuaternion(player);
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
  ahead.y = 0;
  right.y = 0;

  if (ahead.lengthSq() < 1e-6) {
    ahead.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  } else {
    ahead.normalize();
  }

  if (right.lengthSq() < 1e-6) {
    right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  } else {
    right.normalize();
  }

  return { forward: ahead, right };
}

export function gaze(player, out = new THREE.Vector3()) {
  return out.set(0, 0, -1).applyQuaternion(viewQuaternion(player));
}
