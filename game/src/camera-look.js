// Camera orientation as three scalars: yaw, pitch and roll. Yaw and pitch steer
// the view while roll is the half turn that comes with a gravity flip. Scalars
// keep the roll animation (and undoing it) trivial, and the eye simply slides
// from one end of the body to the other as the roll passes 90 degrees.

import * as THREE from 'three';
import { BODY, VIEW } from './settings.js';

const yawPitchRoll = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchQuat = new THREE.Quaternion();
const upAxis = new THREE.Vector3(0, 1, 0);
const unrolledUp = new THREE.Vector3();
const realUp = new THREE.Vector3();
const forwardVec = new THREE.Vector3();

export function viewQuaternion(player, out = new THREE.Quaternion()) {
  yawPitchRoll.set(player.pitch, player.yaw, player.roll, 'YXZ');
  return out.setFromEuler(yawPitchRoll);
}

// The eye is BODY.eye from the feet along the player's own up direction; with a
// half roll that direction points down, so the eye hangs below the feet point.
export function eyePoint(player, out = new THREE.Vector3()) {
  return out.set(player.pos.x, player.pos.y + Math.cos(player.roll) * BODY.eye, player.pos.z);
}

// Mouse or arrow-key look. Upside down, the screen's up is the world's down, so
// the same drag turns the view the other way.
export function lookBy(player, dx, dy) {
  const spin = Math.cos(player.roll);
  player.yaw -= dx * VIEW.mouse * spin;
  const pitch = player.pitch - dy * VIEW.mouse * spin;
  player.pitch = Math.max(-VIEW.pitchLimit, Math.min(VIEW.pitchLimit, pitch));
}

// Point the view at a world position with a chosen screen-up vector, then read
// the same orientation back into yaw/pitch/roll so normal look keeps working.
export function aimAt(player, target, up = upAxis) {
  const eye = eyePoint(player);
  const orientation = new THREE.Matrix4().lookAt(eye, target, up);
  const quat = scratchQuat.setFromRotationMatrix(orientation);

  forwardVec.set(0, 0, -1).applyQuaternion(quat);
  player.pitch = Math.asin(Math.max(-1, Math.min(1, forwardVec.y)));
  player.yaw = Math.atan2(-forwardVec.x, -forwardVec.z);

  const level = new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ');
  unrolledUp.set(0, 1, 0).applyEuler(level);
  realUp.set(0, 1, 0).applyQuaternion(quat);
  const sideways = realUp.clone().cross(unrolledUp).dot(forwardVec);
  player.roll = Math.atan2(sideways, realUp.dot(unrolledUp));
  return quat;
}

// Horizontal camera axes for turning WASD into a world direction. When looking
// straight up or down the forward vector has no horizontal part, so yaw alone
// supplies the fallback.
export function groundBasis(player) {
  const quat = viewQuaternion(player);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quat);
  forward.y = 0;
  right.y = 0;

  if (forward.lengthSq() < 1e-6) forward.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  else forward.normalize();

  if (right.lengthSq() < 1e-6) right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  else right.normalize();

  return { forward, right };
}

export function gaze(player, out = new THREE.Vector3()) {
  return out.set(0, 0, -1).applyQuaternion(viewQuaternion(player));
}
